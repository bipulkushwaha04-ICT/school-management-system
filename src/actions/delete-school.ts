"use server";

import { flashTo } from "@/actions/auth";
import { requirePlatformAdmin } from "@/lib/platform-auth";
import {
  permanentlyDeleteSchool,
  SchoolDeletionError,
} from "@/lib/platform-school-deletion";

export async function deleteSchool(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const schoolId = Number(formData.get("id"));
  const confirmationName = String(formData.get("confirmName") ?? "");

  if (!Number.isSafeInteger(schoolId) || schoolId <= 0) {
    await flashTo("/superadmin/schools", "Invalid school ID.", true);
    return;
  }

  if (!confirmationName.trim()) {
    await flashTo(
      "/superadmin/schools",
      "Type the exact school name to confirm deletion.",
      true,
    );
    return;
  }

  if (formData.get("confirmDelete") !== "yes") {
    await flashTo(
      "/superadmin/schools",
      "You must confirm that you understand the permanent deletion.",
      true,
    );
    return;
  }

  let result: Awaited<ReturnType<typeof permanentlyDeleteSchool>>;

  try {
    result = await permanentlyDeleteSchool(
      schoolId,
      confirmationName,
      admin.id,
    );
  } catch (error) {
    console.error("Permanent school deletion failed:", error);

    const message =
      error instanceof SchoolDeletionError
        ? error.message
        : "Deletion failed and the database transaction was rolled back. No partial deletion was committed.";

    await flashTo("/superadmin/schools", message, true);
    return;
  }

  // Keep the success redirect outside the try/catch.
  await flashTo(
    "/superadmin/schools",
    `School "${result.schoolName}" and its associated records were permanently deleted. The platform audit record was preserved.`,
  );
}

