import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  formatFriendlyDbError,
  googleAuthProvider,
  handleFirestoreError,
} from './firebase';
import {
  buildCompactStarterBundle,
  countLiveRecords,
  emptyLiveDataset,
  type CompletionStatus,
  type DbAssignment,
  type DbDeadline,
  type DbEnrollment,
  type DbFaculty,
  type DbStudent,
  type DbSubject,
  type DbWorkloadRecord,
  type LiveDatasetBundle,
  type LiveTableCounts,
  type OptimizationAuditRecord,
  type UserRbacRole,
} from '../engine/liveAdapter';
import type { ImportEntityType } from '../engine/multiCsv';
import type { FlattenResult } from '../engine/types';

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  role: UserRbacRole;
  linkedCode: string;
  department: string;
  email?: string;
}

export interface LiveLoadResponse {
  bundle: LiveDatasetBundle;
  counts: LiveTableCounts;
  audits: OptimizationAuditRecord[];
  syncedAtIso: string;
}

export interface BatchImportSummary {
  entity: ImportEntityType;
  inserted: number;
  updated: number;
  skipped: number;
  failed: { id: string; error: string }[];
}

export type AnyEntityRecord =
  | DbStudent
  | DbFaculty
  | DbSubject
  | DbEnrollment
  | DbAssignment
  | DbDeadline
  | DbWorkloadRecord;

// Firestore caps total security-rule get/exists/existsAfter/getAfter lookups at 20 per writeBatch.
// Keeping FK-checked collections to <= 6 writes per batch prevents batch-lookup rejections.
const FK_BATCH_SIZE = 6;
const PLAIN_BATCH_SIZE = 40;

function sanitizeDisplayName(name: string | null | undefined, email: string | null | undefined): string {
  const candidate = (name ?? '').trim() || (email ? email.split('@')[0] : '') || 'Academic User';
  return candidate.slice(0, 120);
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleAuthProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/**
 * Fetches users/{uid}; on first verified sign-in creates both users/{uid}
 * (bootstrapped HOD only for verified admin email, otherwise student with empty linkedCode)
 * and PII-isolated users/{uid}/private/info.
 */
export async function ensureUserProfile(user: User): Promise<UserProfileDoc> {
  const profilePath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  const profileRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      const data = snap.data();
      const email = user.email ?? undefined;
      return {
        uid: user.uid,
        displayName: String(data.displayName ?? sanitizeDisplayName(user.displayName, user.email)),
        role:
          data.role === 'hod' || data.role === 'faculty' || data.role === 'student'
            ? data.role
            : 'student',
        linkedCode: typeof data.linkedCode === 'string' ? data.linkedCode : '',
        department: typeof data.department === 'string' ? data.department : '',
        email,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  const isBootstrapAdmin =
    Boolean(user.emailVerified) &&
    (user.email ?? '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const initialRole: UserRbacRole = isBootstrapAdmin ? 'hod' : 'student';
  const displayName = sanitizeDisplayName(user.displayName, user.email);

  try {
    await setDoc(profileRef, {
      uid: user.uid,
      displayName,
      role: initialRole,
      linkedCode: '',
      department: isBootstrapAdmin ? 'CSE' : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, profilePath);
  }

  if (user.email) {
    try {
      await setDoc(privateRef, {
        uid: user.uid,
        email: user.email,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      // Log via helper without losing newly created profile access if private doc already existed
      console.error('Private user info sync failed:', formatFriendlyDbError(error), privatePath);
    }
  }

  return {
    uid: user.uid,
    displayName,
    role: initialRole,
    linkedCode: '',
    department: isBootstrapAdmin ? 'CSE' : '',
    email: user.email ?? undefined,
  };
}

/**
 * Explicit one-time bounded read of all 7 academic collections + optimization audit log.
 * Automatically scopes student queries to their linked studentCode per firestore.rules.
 */
export async function loadAllLiveData(profile: UserProfileDoc): Promise<LiveLoadResponse> {
  const isStudent = profile.role === 'student';
  const hasLinkedStudent = isStudent && profile.linkedCode.trim().length > 0;
  const bundle: LiveDatasetBundle = emptyLiveDataset();

  const readCollection = async <T>(
    colName: string,
    q: ReturnType<typeof query>,
    mapDoc: (data: Record<string, unknown>) => T,
  ): Promise<T[]> => {
    try {
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapDoc(d.data() as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const studentsPromise = isStudent
    ? hasLinkedStudent
      ? readCollection<DbStudent>(
          'students',
          query(
            collection(db, 'students'),
            where('studentCode', '==', profile.linkedCode.trim()),
            limit(5),
          ),
          (d) => ({
            studentCode: String(d.studentCode ?? ''),
            name: String(d.name ?? ''),
            department: String(d.department ?? ''),
            semester: Number(d.semester ?? 1),
            section: String(d.section ?? 'A'),
          }),
        )
      : Promise.resolve<DbStudent[]>([])
    : readCollection<DbStudent>(
        'students',
        query(collection(db, 'students'), limit(500)),
        (d) => ({
          studentCode: String(d.studentCode ?? ''),
          name: String(d.name ?? ''),
          department: String(d.department ?? ''),
          semester: Number(d.semester ?? 1),
          section: String(d.section ?? 'A'),
        }),
      );

  const facultyPromise = readCollection<DbFaculty>(
    'faculty',
    query(collection(db, 'faculty'), limit(500)),
    (d) => ({
      facultyCode: String(d.facultyCode ?? ''),
      name: String(d.name ?? ''),
      title: String(d.title ?? ''),
      department: String(d.department ?? ''),
    }),
  );

  const subjectsPromise = readCollection<DbSubject>(
    'subjects',
    query(collection(db, 'subjects'), limit(500)),
    (d) => ({
      subjectCode: String(d.subjectCode ?? ''),
      subjectName: String(d.subjectName ?? ''),
      credits: Number(d.credits ?? 3),
      semester: Number(d.semester ?? 1),
      department: String(d.department ?? ''),
      isElective: Boolean(d.isElective),
      electiveGroup:
        d.electiveGroup === 'dept' || d.electiveGroup === 'open' ? d.electiveGroup : 'core',
      facultyCode: String(d.facultyCode ?? ''),
    }),
  );

  const enrollmentsPromise = isStudent
    ? hasLinkedStudent
      ? readCollection<DbEnrollment>(
          'enrollments',
          query(
            collection(db, 'enrollments'),
            where('studentCode', '==', profile.linkedCode.trim()),
            limit(100),
          ),
          (d) => ({
            studentCode: String(d.studentCode ?? ''),
            subjectCode: String(d.subjectCode ?? ''),
          }),
        )
      : Promise.resolve<DbEnrollment[]>([])
    : readCollection<DbEnrollment>(
        'enrollments',
        query(collection(db, 'enrollments'), limit(1000)),
        (d) => ({
          studentCode: String(d.studentCode ?? ''),
          subjectCode: String(d.subjectCode ?? ''),
        }),
      );

  const assignmentsPromise = readCollection<DbAssignment>(
    'assignments',
    query(collection(db, 'assignments'), limit(500)),
    (d) => ({
      assignmentCode: String(d.assignmentCode ?? ''),
      subjectCode: String(d.subjectCode ?? ''),
      facultyCode: String(d.facultyCode ?? ''),
      title: String(d.title ?? ''),
      assessmentType:
        d.assessmentType === 'labRecord' ||
        d.assessmentType === 'project' ||
        d.assessmentType === 'quiz' ||
        d.assessmentType === 'exam'
          ? d.assessmentType
          : 'assignment',
      estimatedHours: Number(d.estimatedHours ?? 1),
      difficulty: Number(d.difficulty ?? 3),
      movable: Boolean(d.movable),
      lockedReason: typeof d.lockedReason === 'string' ? d.lockedReason : '',
    }),
  );

  const deadlinesPromise = readCollection<DbDeadline>(
    'deadlines',
    query(collection(db, 'deadlines'), limit(500)),
    (d) => ({
      assignmentId: String(d.assignmentId ?? ''),
      facultyCode: String(d.facultyCode ?? ''),
      deadlineDate: String(d.deadlineDate ?? ''),
      deadlineType:
        d.deadlineType === 'soft' ||
        d.deadlineType === 'milestone' ||
        d.deadlineType === 'exam'
          ? d.deadlineType
          : 'hard',
      priority:
        d.priority === 'low' || d.priority === 'high' || d.priority === 'critical'
          ? d.priority
          : 'medium',
    }),
  );

  const workloadPromise = isStudent
    ? hasLinkedStudent
      ? readCollection<DbWorkloadRecord>(
          'workload_records',
          query(
            collection(db, 'workload_records'),
            where('studentCode', '==', profile.linkedCode.trim()),
            limit(200),
          ),
          (d) => ({
            studentCode: String(d.studentCode ?? ''),
            assignmentId: String(d.assignmentId ?? ''),
            estimatedHours: Number(d.estimatedHours ?? 0),
            actualHours: Number(d.actualHours ?? 0),
            completionStatus:
              d.completionStatus === 'in_progress' || d.completionStatus === 'completed'
                ? d.completionStatus
                : 'not_started',
            weekNumber: Number(d.weekNumber ?? 1),
          }),
        )
      : Promise.resolve<DbWorkloadRecord[]>([])
    : readCollection<DbWorkloadRecord>(
        'workload_records',
        query(collection(db, 'workload_records'), limit(1000)),
        (d) => ({
          studentCode: String(d.studentCode ?? ''),
          assignmentId: String(d.assignmentId ?? ''),
          estimatedHours: Number(d.estimatedHours ?? 0),
          actualHours: Number(d.actualHours ?? 0),
          completionStatus:
            d.completionStatus === 'in_progress' || d.completionStatus === 'completed'
              ? d.completionStatus
              : 'not_started',
          weekNumber: Number(d.weekNumber ?? 1),
        }),
      );

  const auditsPromise: Promise<OptimizationAuditRecord[]> =
    profile.role === 'hod' || profile.role === 'faculty'
      ? (async () => {
          try {
            const snap = await getDocs(
              query(
                collection(db, 'optimization_proposals'),
                orderBy('createdAt', 'desc'),
                limit(15),
              ),
            );
            return snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: docSnap.id,
                approvedByUid: String(d.approvedByUid ?? ''),
                moveCount: Number(d.moveCount ?? 0),
                beforePeakHours: Number(d.beforePeakHours ?? 0),
                afterPeakHours: Number(d.afterPeakHours ?? 0),
                beforeStudentWeeksOver: Number(d.beforeStudentWeeksOver ?? 0),
                afterStudentWeeksOver: Number(d.afterStudentWeeksOver ?? 0),
                summary: String(d.summary ?? ''),
                status: 'approved' as const,
                createdAtIso: timestampToIso(d.createdAt),
              };
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.LIST, 'optimization_proposals');
          }
        })()
      : Promise.resolve([]);

  const [students, faculty, subjects, enrollments, assignments, deadlines, workloadRecords, audits] =
    await Promise.all([
      studentsPromise,
      facultyPromise,
      subjectsPromise,
      enrollmentsPromise,
      assignmentsPromise,
      deadlinesPromise,
      workloadPromise,
      auditsPromise,
    ]);

  bundle.students = students.sort((a, b) => a.studentCode.localeCompare(b.studentCode));
  bundle.faculty = faculty.sort((a, b) => a.facultyCode.localeCompare(b.facultyCode));
  bundle.subjects = subjects.sort((a, b) => a.subjectCode.localeCompare(b.subjectCode));
  bundle.enrollments = enrollments;
  bundle.assignments = assignments.sort((a, b) => a.assignmentCode.localeCompare(b.assignmentCode));
  bundle.deadlines = deadlines.sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate));
  bundle.workloadRecords = workloadRecords;

  return {
    bundle,
    counts: countLiveRecords(bundle),
    audits,
    syncedAtIso: new Date().toISOString(),
  };
}

export async function listUserProfilesForHod(): Promise<UserProfileDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: docSnap.id,
          displayName: String(d.displayName ?? docSnap.id),
          role:
            d.role === 'hod' || d.role === 'faculty' || d.role === 'student'
              ? (d.role as UserRbacRole)
              : 'student',
          linkedCode: typeof d.linkedCode === 'string' ? d.linkedCode : '',
          department: typeof d.department === 'string' ? d.department : '',
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserRoleForHod(
  targetUid: string,
  role: UserRbacRole,
  linkedCode: string,
  department: string,
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role,
      linkedCode: linkedCode.trim(),
      department: department.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function getRecordDocId(entity: ImportEntityType, rec: AnyEntityRecord): string {
  switch (entity) {
    case 'students':
      return (rec as DbStudent).studentCode;
    case 'faculty':
      return (rec as DbFaculty).facultyCode;
    case 'subjects':
      return (rec as DbSubject).subjectCode;
    case 'enrollments': {
      const e = rec as DbEnrollment;
      return `${e.studentCode}__${e.subjectCode}`;
    }
    case 'assignments':
      return (rec as DbAssignment).assignmentCode;
    case 'deadlines':
      return `DL_${(rec as DbDeadline).assignmentId}`;
    case 'workload_records': {
      const w = rec as DbWorkloadRecord;
      return `${w.studentCode}__${w.assignmentId}`;
    }
  }
}

function getExistingIdSet(entity: ImportEntityType, bundle: LiveDatasetBundle): Set<string> {
  switch (entity) {
    case 'students':
      return new Set(bundle.students.map((s) => s.studentCode));
    case 'faculty':
      return new Set(bundle.faculty.map((f) => f.facultyCode));
    case 'subjects':
      return new Set(bundle.subjects.map((s) => s.subjectCode));
    case 'enrollments':
      return new Set(bundle.enrollments.map((e) => `${e.studentCode}__${e.subjectCode}`));
    case 'assignments':
      return new Set(bundle.assignments.map((a) => a.assignmentCode));
    case 'deadlines':
      return new Set(bundle.deadlines.map((d) => `DL_${d.assignmentId}`));
    case 'workload_records':
      return new Set(bundle.workloadRecords.map((w) => `${w.studentCode}__${w.assignmentId}`));
  }
}

/**
 * Safely writes validated CSV entity records using chunked Firestore writeBatches
 * respecting the 20 rule-lookup cap per batch and exact firestore.rules field sets.
 */
export async function batchImportEntityRecords(
  entity: ImportEntityType,
  records: readonly AnyEntityRecord[],
  uid: string,
  existingBundle: LiveDatasetBundle,
  allowUpdateExisting: boolean,
  onProgress?: (processed: number, total: number) => void,
): Promise<BatchImportSummary> {
  const existingIds = getExistingIdSet(entity, existingBundle);
  const chunkSize =
    entity === 'students' || entity === 'faculty' ? PLAIN_BATCH_SIZE : FK_BATCH_SIZE;

  const summary: BatchImportSummary = {
    entity,
    inserted: 0,
    updated: 0,
    skipped: 0,
    failed: [],
  };

  interface PendingWrite {
    id: string;
    mode: 'create' | 'update';
    record: AnyEntityRecord;
  }

  const queue: PendingWrite[] = [];
  for (const record of records) {
    const id = getRecordDocId(entity, record);
    const exists = existingIds.has(id);
    if (exists) {
      if (!allowUpdateExisting || entity === 'enrollments') {
        summary.skipped += 1;
        continue;
      }
      queue.push({ id, mode: 'update', record });
    } else {
      queue.push({ id, mode: 'create', record });
    }
  }

  const total = queue.length;
  let processed = 0;
  onProgress?.(0, total);

  const stageOperation = (batch: ReturnType<typeof writeBatch>, item: PendingWrite) => {
    const ref = doc(db, entity, item.id);
    if (item.mode === 'create') {
      switch (entity) {
        case 'students': {
          const r = item.record as DbStudent;
          batch.set(ref, {
            studentCode: r.studentCode,
            name: r.name,
            department: r.department,
            semester: Math.round(r.semester),
            section: r.section,
            createdBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'faculty': {
          const r = item.record as DbFaculty;
          batch.set(ref, {
            facultyCode: r.facultyCode,
            name: r.name,
            title: r.title,
            department: r.department,
            createdBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'subjects': {
          const r = item.record as DbSubject;
          batch.set(ref, {
            subjectCode: r.subjectCode,
            subjectName: r.subjectName,
            credits: r.credits,
            semester: Math.round(r.semester),
            department: r.department,
            isElective: r.isElective,
            electiveGroup: r.electiveGroup,
            facultyCode: r.facultyCode,
            createdBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'enrollments': {
          const r = item.record as DbEnrollment;
          batch.set(ref, {
            studentCode: r.studentCode,
            subjectCode: r.subjectCode,
            createdBy: uid,
            createdAt: serverTimestamp(),
          });
          break;
        }
        case 'assignments': {
          const r = item.record as DbAssignment;
          batch.set(ref, {
            assignmentCode: r.assignmentCode,
            subjectCode: r.subjectCode,
            facultyCode: r.facultyCode,
            title: r.title,
            assessmentType: r.assessmentType,
            estimatedHours: r.estimatedHours,
            difficulty: Math.round(r.difficulty),
            movable: r.movable,
            lockedReason: r.lockedReason,
            createdBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'deadlines': {
          const r = item.record as DbDeadline;
          batch.set(ref, {
            assignmentId: r.assignmentId,
            facultyCode: r.facultyCode,
            deadlineDate: r.deadlineDate,
            deadlineType: r.deadlineType,
            priority: r.priority,
            updatedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'workload_records': {
          const r = item.record as DbWorkloadRecord;
          batch.set(ref, {
            studentCode: r.studentCode,
            assignmentId: r.assignmentId,
            estimatedHours: r.estimatedHours,
            actualHours: r.actualHours,
            completionStatus: r.completionStatus,
            weekNumber: Math.round(r.weekNumber),
            loggedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          break;
        }
      }
    } else {
      switch (entity) {
        case 'students': {
          const r = item.record as DbStudent;
          batch.update(ref, {
            name: r.name,
            department: r.department,
            semester: Math.round(r.semester),
            section: r.section,
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'faculty': {
          const r = item.record as DbFaculty;
          batch.update(ref, {
            name: r.name,
            title: r.title,
            department: r.department,
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'subjects': {
          const r = item.record as DbSubject;
          batch.update(ref, {
            subjectName: r.subjectName,
            credits: r.credits,
            semester: Math.round(r.semester),
            department: r.department,
            isElective: r.isElective,
            electiveGroup: r.electiveGroup,
            facultyCode: r.facultyCode,
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'assignments': {
          const r = item.record as DbAssignment;
          batch.update(ref, {
            subjectCode: r.subjectCode,
            facultyCode: r.facultyCode,
            title: r.title,
            assessmentType: r.assessmentType,
            estimatedHours: r.estimatedHours,
            difficulty: Math.round(r.difficulty),
            movable: r.movable,
            lockedReason: r.lockedReason,
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'deadlines': {
          const r = item.record as DbDeadline;
          batch.update(ref, {
            facultyCode: r.facultyCode,
            deadlineDate: r.deadlineDate,
            deadlineType: r.deadlineType,
            priority: r.priority,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'workload_records': {
          const r = item.record as DbWorkloadRecord;
          batch.update(ref, {
            estimatedHours: r.estimatedHours,
            actualHours: r.actualHours,
            completionStatus: r.completionStatus,
            weekNumber: Math.round(r.weekNumber),
            loggedBy: uid,
            updatedAt: serverTimestamp(),
          });
          break;
        }
        case 'enrollments':
          break;
      }
    }
  };

  for (let i = 0; i < queue.length; i += chunkSize) {
    const chunk = queue.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      stageOperation(batch, item);
    }
    try {
      await batch.commit();
      for (const item of chunk) {
        if (item.mode === 'create') summary.inserted += 1;
        else summary.updated += 1;
      }
    } catch {
      // Fallback to single-doc commits so one bad record doesn't discard valid siblings in the chunk
      for (const item of chunk) {
        const single = writeBatch(db);
        stageOperation(single, item);
        try {
          await single.commit();
          if (item.mode === 'create') summary.inserted += 1;
          else summary.updated += 1;
        } catch (singleErr) {
          summary.failed.push({
            id: item.id,
            error: formatFriendlyDbError(singleErr),
          });
        }
      }
    }
    processed += chunk.length;
    onProgress?.(processed, total);
  }

  return summary;
}

/**
 * Explicit one-click starter seed writing strictly 10 synthetic documents
 * in strict FK dependency order (faculty -> subjects -> students -> enrollments -> assignments -> deadlines).
 */
export async function seedCompactStarterSample(
  uid: string,
  existingBundle: LiveDatasetBundle,
): Promise<{ totalInserted: number; totalSkipped: number; failed: number }> {
  const starter = buildCompactStarterBundle();
  const order: { entity: ImportEntityType; rows: AnyEntityRecord[] }[] = [
    { entity: 'faculty', rows: starter.faculty },
    { entity: 'subjects', rows: starter.subjects },
    { entity: 'students', rows: starter.students },
    { entity: 'enrollments', rows: starter.enrollments },
    { entity: 'assignments', rows: starter.assignments },
    { entity: 'deadlines', rows: starter.deadlines },
  ];

  let totalInserted = 0;
  let totalSkipped = 0;
  let failed = 0;

  for (const step of order) {
    const res = await batchImportEntityRecords(
      step.entity,
      step.rows,
      uid,
      existingBundle,
      false,
    );
    totalInserted += res.inserted;
    totalSkipped += res.skipped;
    failed += res.failed.length;
  }

  return { totalInserted, totalSkipped, failed };
}

export async function upsertAssignmentAndDeadline(
  uid: string,
  assignment: DbAssignment,
  deadline: DbDeadline,
  isUpdate: boolean,
  userRole: UserRbacRole,
): Promise<void> {
  const asgRef = doc(db, 'assignments', assignment.assignmentCode);
  const dlRef = doc(db, 'deadlines', `DL_${deadline.assignmentId}`);
  const batch = writeBatch(db);

  if (isUpdate) {
    if (userRole === 'hod') {
      batch.update(asgRef, {
        subjectCode: assignment.subjectCode,
        facultyCode: assignment.facultyCode,
        title: assignment.title,
        assessmentType: assignment.assessmentType,
        estimatedHours: assignment.estimatedHours,
        difficulty: Math.round(assignment.difficulty),
        movable: assignment.movable,
        lockedReason: assignment.lockedReason,
        updatedAt: serverTimestamp(),
      });
      batch.update(dlRef, {
        facultyCode: deadline.facultyCode,
        deadlineDate: deadline.deadlineDate,
        deadlineType: deadline.deadlineType,
        priority: deadline.priority,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      // Faculty update must not change subjectCode or facultyCode keys per firestore.rules Action 2
      batch.update(asgRef, {
        title: assignment.title,
        assessmentType: assignment.assessmentType,
        estimatedHours: assignment.estimatedHours,
        difficulty: Math.round(assignment.difficulty),
        movable: assignment.movable,
        lockedReason: assignment.lockedReason,
        updatedAt: serverTimestamp(),
      });
      batch.update(dlRef, {
        deadlineDate: deadline.deadlineDate,
        deadlineType: deadline.deadlineType,
        priority: deadline.priority,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } else {
    batch.set(asgRef, {
      assignmentCode: assignment.assignmentCode,
      subjectCode: assignment.subjectCode,
      facultyCode: assignment.facultyCode,
      title: assignment.title,
      assessmentType: assignment.assessmentType,
      estimatedHours: assignment.estimatedHours,
      difficulty: Math.round(assignment.difficulty),
      movable: assignment.movable,
      lockedReason: assignment.lockedReason,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(dlRef, {
      assignmentId: deadline.assignmentId,
      facultyCode: deadline.facultyCode,
      deadlineDate: deadline.deadlineDate,
      deadlineType: deadline.deadlineType,
      priority: deadline.priority,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `assignments/${assignment.assignmentCode}`,
    );
  }
}

export async function deleteAssignmentAndDeadline(assignmentCode: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'deadlines', `DL_${assignmentCode}`));
  batch.delete(doc(db, 'assignments', assignmentCode));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `assignments/${assignmentCode}`);
  }
}

export async function upsertStudentWorkloadLog(
  uid: string,
  studentCode: string,
  assignmentId: string,
  estimatedHours: number,
  actualHours: number,
  weekNumber: number,
  completionStatus: CompletionStatus,
  existsInDb: boolean,
  userRole: UserRbacRole,
): Promise<void> {
  const docId = `${studentCode}__${assignmentId}`;
  const ref = doc(db, 'workload_records', docId);
  const clampedWeek = Math.max(1, Math.min(26, Math.round(weekNumber)));

  try {
    if (existsInDb) {
      if (userRole === 'hod') {
        await updateDoc(ref, {
          estimatedHours,
          actualHours,
          completionStatus,
          weekNumber: clampedWeek,
          loggedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          actualHours,
          completionStatus,
          loggedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, {
        studentCode,
        assignmentId,
        estimatedHours,
        actualHours,
        completionStatus,
        weekNumber: clampedWeek,
        loggedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsInDb ? OperationType.UPDATE : OperationType.CREATE,
      `workload_records/${docId}`,
    );
  }
}

/**
 * HOD-only explicit human-approved persistence of a Flatten Peaks proposal.
 * Consolidates final target date per moved task, updates deadlines/DL_<id> in
 * safe <= 6-doc batches, and records an immutable optimization_proposals audit entry.
 */
export async function approveAndSaveFlattenProposal(
  uid: string,
  proposal: FlattenResult,
  existingDeadlines: readonly DbDeadline[],
  customNote?: string,
): Promise<OptimizationAuditRecord> {
  const finalDateByTask = new Map<string, string>();
  const beforeDateByTask = new Map(proposal.beforeTasks.map((t) => [t.id, t.dueDate]));
  for (const t of proposal.afterTasks) {
    if (beforeDateByTask.get(t.id) !== t.dueDate) {
      finalDateByTask.set(t.id, t.dueDate);
    }
  }

  const deadlineMap = new Map(existingDeadlines.map((d) => [d.assignmentId, d]));
  const updates = Array.from(finalDateByTask.entries()).map(([assignmentId, deadlineDate]) => ({
    assignmentId,
    deadlineDate,
    existing: deadlineMap.get(assignmentId),
  }));

  if (updates.length === 0) {
    throw new Error('No net deadline changes to persist.');
  }

  for (let i = 0; i < updates.length; i += FK_BATCH_SIZE) {
    const chunk = updates.slice(i, i + FK_BATCH_SIZE);
    const batch = writeBatch(db);
    for (const u of chunk) {
      const ref = doc(db, 'deadlines', `DL_${u.assignmentId}`);
      batch.update(ref, {
        deadlineDate: u.deadlineDate,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'deadlines');
    }
  }

  const moveLabel = updates
    .slice(0, 6)
    .map((u) => `${u.assignmentId}→${u.deadlineDate}`)
    .join(', ');
  const baseSummary = `Approved ${updates.length} shift${updates.length === 1 ? '' : 's'} (${moveLabel}${updates.length > 6 ? ', …' : ''}). Peak ${proposal.beforeMetrics.peakWeeklyLoad.toFixed(1)}h → ${proposal.afterMetrics.peakWeeklyLoad.toFixed(1)}h.`;
  const summary = (
    customNote && customNote.trim().length > 0
      ? `${baseSummary} Note: ${customNote.trim()}`
      : baseSummary
  ).slice(0, 600);

  const proposalId = `PROP_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const auditRef = doc(db, 'optimization_proposals', proposalId);

  try {
    await setDoc(auditRef, {
      approvedByUid: uid,
      moveCount: Math.max(1, Math.min(50, updates.length)),
      beforePeakHours: proposal.beforeMetrics.peakWeeklyLoad,
      afterPeakHours: proposal.afterMetrics.peakWeeklyLoad,
      beforeStudentWeeksOver: Math.round(proposal.beforeMetrics.studentWeeksOverCap),
      afterStudentWeeksOver: Math.round(proposal.afterMetrics.studentWeeksOverCap),
      summary,
      status: 'approved',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `optimization_proposals/${proposalId}`);
  }

  return {
    id: proposalId,
    approvedByUid: uid,
    moveCount: updates.length,
    beforePeakHours: proposal.beforeMetrics.peakWeeklyLoad,
    afterPeakHours: proposal.afterMetrics.peakWeeklyLoad,
    beforeStudentWeeksOver: Math.round(proposal.beforeMetrics.studentWeeksOverCap),
    afterStudentWeeksOver: Math.round(proposal.afterMetrics.studentWeeksOverCap),
    summary,
    status: 'approved',
    createdAtIso: new Date().toISOString(),
  };
}
