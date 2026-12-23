import type { Pool } from "pg";
import { acquireStudentLock, assertStudentLimitInTransaction } from "./subscriptions";

/**
 * Student creation under the per-school subscription limit.
 *
 * Lock order (shared with restore): the transaction first takes the single
 * per-school advisory lock `school_students:<schoolId>` and holds it until
 * COMMIT/ROLLBACK. It then reads the feature flag, plan limit and current
 * student count, and finally inserts the student. No other advisory locks are
 * acquired while holding this lock, and a transaction only ever locks one
 * school, so concurrent create/restore operations serialize without forming a
 * deadlock cycle.
 */
export type NewStudentInput = {
  name: string;
  admissionNo: string;
  dob: string | null;
  gender: string | null;
  address: string | null;
  contact: string | null;
  email: string | null;
  nationality: string | null;
  bloodGroup: string | null;
  fatherName: string | null;
  motherName: string | null;
  guardianName: string | null;
  guardianContact: string | null;
  guardianOccupation: string | null;
  previousSchool: string | null;
};

export type CreateStudentResult =
  | { ok: true; id: number }
  | { ok: false; error: string };

export async function createStudentWithinLimit(
  pool: Pool,
  schoolId: number,
  data: NewStudentInput,
): Promise<CreateStudentResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await acquireStudentLock(client, schoolId);
    const limitError = await assertStudentLimitInTransaction(client, schoolId);
    if (limitError) {
      await client.query("ROLLBACK");
      return { ok: false, error: limitError };
    }
    const inserted = await client.query<{ id: number }>(
      `INSERT INTO students
        (school_id, name, admission_no, dob, gender, address, contact, email,
         nationality, blood_group, father_name, mother_name, guardian_name,
         guardian_contact, guardian_occupation, previous_school)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING id`,
      [
        schoolId,
        data.name,
        data.admissionNo,
        data.dob,
        data.gender,
        data.address,
        data.contact,
        data.email,
        data.nationality,
        data.bloodGroup,
        data.fatherName,
        data.motherName,
        data.guardianName,
        data.guardianContact,
        data.guardianOccupation,
        data.previousSchool,
      ],
    );
    const id = inserted.rows[0]?.id;
    if (!id) throw new Error("Student creation failed.");
    await client.query("COMMIT");
    return { ok: true, id };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((error as { code?: string }).code === "23505") {
      return { ok: false, error: `Admission number ${data.admissionNo} is already in use.` };
    }
    throw error;
  } finally {
    client.release();
  }
}
