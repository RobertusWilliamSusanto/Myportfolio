// Pure erasable-TypeScript visibility helpers so Node 24 can import this module directly.

export interface PublicTagged {
  public?: boolean;
}

export function isPublicEntry(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object') return true;
  if ('public' in entry) {
    return (entry as PublicTagged).public !== false;
  }
  return true;
}

function sanitizeField<T>(entry: T, emptyValue: unknown): T {
  if (!entry || typeof entry !== 'object') return entry;
  if ('public' in entry && (entry as PublicTagged).public === false) {
    if ('value' in entry) {
      return { ...(entry as Record<string, unknown>), value: emptyValue } as T;
    }
    if ('url' in entry) {
      return { ...(entry as Record<string, unknown>), url: null } as T;
    }
  }
  return entry;
}

function filterRecordByPublic<T extends PublicTagged>(rec: Record<string, T> | undefined): Record<string, T> {
  if (!rec) return {};
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (isPublicEntry(v)) {
      out[k] = v;
    }
  }
  return out;
}

export interface ProfileLike {
  identity: {
    name: PublicTagged & { value: string };
    headline: PublicTagged & { id: string; en: string };
    location: PublicTagged & { city: string; country: string; display: string };
    email: PublicTagged & { value: string };
    phone: PublicTagged & { value: string | null };
    student_id: PublicTagged & { value: string | null };
    availability: PublicTagged & { status: unknown; open_to_work: boolean };
  };
  summary: {
    id: PublicTagged & { value: string };
    en: PublicTagged & { value: string };
  };
  education: Array<{
    institution: PublicTagged;
    faculty: PublicTagged;
    department: PublicTagged;
    degree: PublicTagged;
    period: PublicTagged;
    status: PublicTagged;
    location: PublicTagged;
    description: PublicTagged;
  }>;
  projects: Array<{
    id: string;
    room?: string;
    title: PublicTagged;
    badge?: PublicTagged;
    category: PublicTagged;
    flagship?: PublicTagged;
    impact?: PublicTagged;
    description: PublicTagged;
    tech_stack: PublicTagged & { value: string[] };
    release_meta?: PublicTagged & { version: string; os: string; size: string };
    assets?: {
      image?: PublicTagged & { source?: string | null; alt?: unknown; orientation?: string };
    };
    links?: Record<string, PublicTagged & { url?: string | null }>;
  }>;
  experience: Array<{
    id: string;
    title: PublicTagged;
    institution: PublicTagged;
    period: PublicTagged;
    type: PublicTagged;
    description: PublicTagged;
    tags: PublicTagged & { value: string[] };
  }>;
  skills: Record<
    string,
    {
      category: PublicTagged;
      description: PublicTagged;
      items: PublicTagged & { value: unknown[] };
    }
  >;
  certifications?: Array<{
    name: PublicTagged;
    category: PublicTagged;
  }>;
  links: Record<string, PublicTagged & { url: string; display: string }>;
}

export function filterPublicProfile<T extends ProfileLike>(raw: T): T {
  const { identity, summary } = raw;

  const filteredIdentity = {
    ...identity,
    name: sanitizeField(identity.name, ''),
    headline: identity.headline.public === false ? { id: '', en: '', public: false } : identity.headline,
    location:
      identity.location.public === false
        ? { city: '', country: '', display: '', public: false }
        : identity.location,
    email: sanitizeField(identity.email, ''),
    phone: sanitizeField(identity.phone, null),
    student_id: sanitizeField(identity.student_id, null),
    availability:
      identity.availability.public === false
        ? { status: { id: '', en: '' }, open_to_work: false, public: false }
        : identity.availability
  };

  const filteredSummary = {
    id: sanitizeField(summary.id, ''),
    en: sanitizeField(summary.en, '')
  };

  const filteredEducation = raw.education
    .filter((edu) => isPublicEntry(edu.institution))
    .map((edu) => ({
      institution: edu.institution,
      faculty: sanitizeField(edu.faculty, ''),
      department: sanitizeField(edu.department, ''),
      degree: sanitizeField(edu.degree, ''),
      period: sanitizeField(edu.period, ''),
      status: sanitizeField(edu.status, ''),
      location: sanitizeField(edu.location, ''),
      description: sanitizeField(edu.description, '')
    }));

  const filteredProjects = raw.projects
    .filter((proj) => isPublicEntry(proj.title))
    .map((proj) => ({
      ...proj,
      badge: proj.badge ? sanitizeField(proj.badge, '') : undefined,
      category: sanitizeField(proj.category, ''),
      flagship: proj.flagship ? sanitizeField(proj.flagship, false) : undefined,
      impact: proj.impact ? sanitizeField(proj.impact, '') : undefined,
      description: sanitizeField(proj.description, ''),
      tech_stack: sanitizeField(proj.tech_stack, []),
      release_meta: proj.release_meta && isPublicEntry(proj.release_meta) ? proj.release_meta : undefined,
      assets: proj.assets
        ? {
            image:
              proj.assets.image && isPublicEntry(proj.assets.image)
                ? proj.assets.image
                : { source: null, alt: null, public: false }
          }
        : undefined,
      links: filterRecordByPublic(proj.links)
    }));

  const filteredExperience = raw.experience
    .filter((exp) => isPublicEntry(exp.title))
    .map((exp) => ({
      ...exp,
      institution: sanitizeField(exp.institution, ''),
      period: sanitizeField(exp.period, ''),
      type: sanitizeField(exp.type, ''),
      description: sanitizeField(exp.description, ''),
      tags: sanitizeField(exp.tags, [])
    }));

  const filteredSkills: Record<string, ProfileLike['skills'][string]> = {};
  for (const [key, group] of Object.entries(raw.skills)) {
    if (!isPublicEntry(group.category)) continue;
    filteredSkills[key] = {
      category: group.category,
      description: sanitizeField(group.description, ''),
      items: sanitizeField(group.items, [])
    };
  }

  const filteredCerts = (raw.certifications || [])
    .filter((cert) => isPublicEntry(cert.name))
    .map((cert) => ({
      name: cert.name,
      category: sanitizeField(cert.category, '')
    }));

  const filteredLinks = filterRecordByPublic(raw.links);

  return {
    ...raw,
    identity: filteredIdentity,
    summary: filteredSummary,
    education: filteredEducation,
    projects: filteredProjects,
    experience: filteredExperience,
    skills: filteredSkills,
    certifications: raw.certifications ? filteredCerts : undefined,
    links: filteredLinks
  };
}
