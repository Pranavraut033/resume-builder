"use server";

import { Prisma, Profile } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  SAMPLE_BASE_PROFILE,
  SAMPLE_PROFILE_LABEL,
} from "@/lib/sample/fixtures";
import {
  normalizeEducation,
  normalizeSkills,
  ResumeJSON,
} from "@/types/resume";
import {
  parseResumeRules,
  RESUME_RULE_DEFAULTS,
  ResumeRules,
  ResumeRulesSchema,
} from "@/types/resumeRules";

export type ProfileSummary = {
  id: number;
  label: string;
  name: string;
  email: string;
};

/**
 * List all profiles (id + label + contact name/email for display), oldest
 * first. The sample goes last: callers take the first one as the default, and
 * a real profile must win over the fictional person.
 */
export async function getAllProfiles(): Promise<ProfileSummary[]> {
  const profiles = await prisma.profile.findMany({
    select: { id: true, label: true, name: true, email: true },
    orderBy: { createdAt: "asc" },
  });
  return profiles.sort(
    (a, b) =>
      Number(a.label === SAMPLE_PROFILE_LABEL) -
      Number(b.label === SAMPLE_PROFILE_LABEL)
  );
}

/**
 * Get a specific profile by id. Falls back to the first profile when id is null.
 */
export async function getProfileById(
  id: number | null | undefined
): Promise<(ResumeJSON & { label: string }) | null> {
  const profileId = id || (await getAllProfiles())[0]?.id;
  if (!profileId) return null;
  const profile = await prisma.profile.findUnique({ where: { id: profileId } });

  if (!profile) return null;

  return profileDataToResumeJson(profile);
}

/**
 * Create a brand-new profile with the given label. Returns the new profile id.
 */
export async function createProfile(
  label: string,
  resumeJson?: Partial<ResumeJSON>
): Promise<{ id: number }> {
  const now = new Date().toISOString();
  const profile = await prisma.profile.create({
    data: {
      label: label.trim() || "New Profile",
      name: resumeJson?.header?.name ?? "",
      email: resumeJson?.header?.email ?? "",
      headline: resumeJson?.header?.headline ?? null,
      phone: resumeJson?.header?.phone ?? null,
      location: resumeJson?.header?.location ?? null,
      linkedin: resumeJson?.header?.linkedin ?? null,
      github: resumeJson?.header?.github ?? null,
      website: resumeJson?.header?.website ?? null,
      workAuthorization: resumeJson?.header?.workAuthorization ?? null,
      nationality: resumeJson?.header?.nationality ?? null,
      dateOfBirth: resumeJson?.header?.dateOfBirth ?? null,
      photo: resumeJson?.header?.photoDataUrl ?? null,
      summary: resumeJson?.summary ?? null,
      skillsJson: JSON.stringify(resumeJson?.skills ?? []),
      experienceJson: JSON.stringify(resumeJson?.experience ?? []),
      projectsJson: JSON.stringify(resumeJson?.projects ?? []),
      educationJson: JSON.stringify(resumeJson?.education ?? []),
      certificationsJson: JSON.stringify(resumeJson?.certifications ?? []),
      publicationsJson: resumeJson?.publications
        ? JSON.stringify(resumeJson.publications)
        : null,
      languagesJson: resumeJson?.languages
        ? JSON.stringify(resumeJson.languages)
        : null,
      volunteerJson: resumeJson?.volunteer
        ? JSON.stringify(resumeJson.volunteer)
        : null,
      awardsJson: resumeJson?.awards ? JSON.stringify(resumeJson.awards) : null,
      hobbiesJson: resumeJson?.hobbies
        ? JSON.stringify(resumeJson.hobbies)
        : null,
      createdAt: now,
      updatedAt: now,
    },
  });
  return { id: profile.id };
}

/**
 * Update an existing profile's resume data and optional label.
 */
export async function updateProfile(
  id: number,
  resumeJson: ResumeJSON,
  label?: string
): Promise<{ success: boolean }> {
  const data: Prisma.ProfileUpdateInput = {
    ...resumeJsonToProfileData(resumeJson),
    updatedAt: new Date().toISOString(),
  };
  if (label !== undefined) data.label = label.trim() || "Profile";

  // Someone wrote their own name into the sample profile: it is theirs now, so
  // it must lose the label that "Remove sample" deletes by. Not named after
  // them, because an autosave can land halfway through typing the name.
  const name = resumeJson.header.name.trim();
  if (name && name !== SAMPLE_BASE_PROFILE.header.name) {
    const current =
      data.label ??
      (
        await prisma.profile.findUnique({
          where: { id },
          select: { label: true },
        })
      )?.label;
    if (current === SAMPLE_PROFILE_LABEL) data.label = "My profile";
  }

  await prisma.profile.update({ where: { id }, data });
  return { success: true };
}

/**
 * Resume rules of a profile (the first profile when id is null), on top of
 * RESUME_RULE_DEFAULTS. Just the defaults when none are stored or the stored
 * JSON is invalid.
 */
export async function getResumeRules(
  id: number | null | undefined
): Promise<ResumeRules> {
  const profileId = id || (await getAllProfiles())[0]?.id;
  const profile = profileId
    ? await prisma.profile.findUnique({
        where: { id: profileId },
        select: { rulesJson: true },
      })
    : null;
  return {
    ...RESUME_RULE_DEFAULTS,
    ...parseResumeRules(profile?.rulesJson ?? null),
  };
}

/**
 * Validate and store a profile's resume rules. Returns the stored rules, or
 * an error when they are invalid or the profile does not exist.
 */
export async function setResumeRules(
  id: number,
  rules: unknown
): Promise<{ rules: ResumeRules } | { error: string }> {
  const parsed = ResumeRulesSchema.safeParse(rules);
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    return { error: `Invalid rules at ${path.join(".") || "/"}: ${message}` };
  }
  try {
    await prisma.profile.update({
      where: { id },
      data: { rulesJson: JSON.stringify(parsed.data) },
    });
  } catch {
    return { error: `No profile found with id ${id}.` };
  }
  return { rules: parsed.data };
}

/**
 * Delete a profile by id. Cannot delete if it is the last profile.
 */
export async function deleteProfile(
  id: number
): Promise<{ success: boolean; error?: string }> {
  const count = await prisma.profile.count();
  if (count <= 1) {
    return { success: false, error: "Cannot delete the last profile." };
  }
  await prisma.profile.delete({ where: { id } });
  return { success: true };
}

// TODO: need to handle json parsing errors and validation here, currently assumes data is always valid
function profileDataToResumeJson(
  profile: Profile
): ResumeJSON & { label: string } {
  return {
    label: profile.label,
    header: {
      name: profile.name,
      email: profile.email,
      headline: profile.headline || "",
      phone: profile.phone || null,
      location: profile.location || null,
      linkedin: profile.linkedin || null,
      github: profile.github || null,
      website: profile.website || null,
      workAuthorization: profile.workAuthorization || null,
      nationality: profile.nationality || null,
      dateOfBirth: profile.dateOfBirth || null,
      photoDataUrl: profile.photo || null,
    },
    summary: profile.summary || "",
    experience: JSON.parse(profile.experienceJson),
    projects: JSON.parse(profile.projectsJson),
    skills: normalizeSkills(JSON.parse(profile.skillsJson)),
    education: normalizeEducation(JSON.parse(profile.educationJson)),
    certifications: JSON.parse(profile.certificationsJson),
    publications: profile.publicationsJson
      ? JSON.parse(profile.publicationsJson)
      : [],
    languages: profile.languagesJson ? JSON.parse(profile.languagesJson) : [],
    volunteer: profile.volunteerJson ? JSON.parse(profile.volunteerJson) : [],
    awards: profile.awardsJson ? JSON.parse(profile.awardsJson) : [],
    hobbies: profile.hobbiesJson ? JSON.parse(profile.hobbiesJson) : [],
    sectionLayout: null,
  } satisfies ResumeJSON & { label: string };
}

// TODO: need to handle json parsing errors and validation here, currently assumes data is always valid
function resumeJsonToProfileData(
  resumeJson: ResumeJSON
): Omit<Prisma.ProfileCreateInput, "id" | "createdAt" | "updatedAt"> {
  return {
    name: resumeJson.header.name,
    email: resumeJson.header.email,
    headline: resumeJson.header.headline || null,
    phone: resumeJson.header.phone || null,
    location: resumeJson.header.location || null,
    linkedin: resumeJson.header.linkedin || null,
    github: resumeJson.header.github || null,
    website: resumeJson.header.website || null,
    workAuthorization: resumeJson.header.workAuthorization || null,
    nationality: resumeJson.header.nationality || null,
    dateOfBirth: resumeJson.header.dateOfBirth || null,
    photo: resumeJson.header.photoDataUrl || null,
    summary: resumeJson.summary || null,
    skillsJson: JSON.stringify(resumeJson.skills),
    experienceJson: JSON.stringify(resumeJson.experience),
    projectsJson: JSON.stringify(resumeJson.projects),
    educationJson: JSON.stringify(resumeJson.education),
    certificationsJson: JSON.stringify(resumeJson.certifications),
    publicationsJson: resumeJson.publications
      ? JSON.stringify(resumeJson.publications)
      : null,
    languagesJson: resumeJson.languages
      ? JSON.stringify(resumeJson.languages)
      : null,
    volunteerJson: resumeJson.volunteer
      ? JSON.stringify(resumeJson.volunteer)
      : null,
    awardsJson: resumeJson.awards ? JSON.stringify(resumeJson.awards) : null,
    hobbiesJson: resumeJson.hobbies ? JSON.stringify(resumeJson.hobbies) : null,
  };
}
