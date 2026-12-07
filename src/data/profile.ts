import profileJson from './profile.json';
import { ProfileSchema, type ProfileData } from './schema';
import { filterPublicProfile } from './visibility';

export const profile: ProfileData = filterPublicProfile(ProfileSchema.parse(profileJson));

export type Lang = 'id' | 'en';

export function getLocalized(field: unknown, lang: Lang = 'id'): string {
  if (field === null || field === undefined) return '';
  if (typeof field === 'string') return field;
  if (typeof field === 'object') {
    const obj = field as Record<string, unknown>;
    if ('value' in obj) {
      return getLocalized(obj.value, lang);
    }
    if (lang in obj) {
      const val = obj[lang];
      if (typeof val === 'string' && val) return val;
      return typeof obj.id === 'string' ? obj.id : '';
    }
    if ('id' in obj && typeof obj.id === 'string') {
      return obj.id;
    }
  }
  return String(field);
}

// Helper selectors for strictly public frontend data
export const identity = profile.identity;
export const summary = profile.summary;
export const projects = profile.projects;
export const experience = profile.experience;
export const skills = profile.skills;
export const education = profile.education;
export const links = profile.links;
export const certifications = profile.certifications;
