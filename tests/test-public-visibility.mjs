import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
import { filterPublicProfile } from '../src/data/visibility.ts';

function main() {
  console.log('=== RUNNING PUBLIC VISIBILITY FILTER TESTS ===');

  const rawProfile = JSON.parse(fs.readFileSync(path.resolve('src/data/profile.json'), 'utf8'));
  const fixture = structuredClone(rawProfile);

  // Inject secret sentinels marked public: false across EVERY collection
  fixture.identity.phone = { value: 'SECRET_PHONE_081234', public: false };
  fixture.identity.student_id = { value: 'SECRET_NIM_999999', public: false };
  fixture.identity.headline = { id: 'SECRET_HEADLINE_ID', en: 'SECRET_HEADLINE_EN', public: false };
  fixture.summary.en = { value: 'SECRET_SUMMARY_EN', public: false };

  fixture.education.push({
    institution: { value: { id: 'SECRET_UNIV', en: 'SECRET_UNIV' }, public: false },
    faculty: { value: 'SECRET_FAC', public: true },
    department: { value: 'SECRET_DEPT', public: true },
    degree: { value: 'S1', public: true },
    period: { value: '2020', public: true },
    status: { value: 'hidden', public: true },
    location: { value: 'Semarang', public: true },
    description: { value: 'SECRET_EDU_DESC', public: true }
  });

  fixture.projects.push({
    id: 'secret-project',
    title: { value: { id: 'SECRET_PROJ', en: 'SECRET_PROJ' }, public: false },
    badge: { value: 'HIDDEN', public: true },
    category: { value: 'Private', public: true },
    description: { value: 'SECRET_PROJ_DESC', public: true },
    tech_stack: { value: ['SECRET_STACK'], public: true },
    assets: { image: { source: '/secret.png', alt: 'secret', public: false } },
    links: { github: { url: 'https://secret.example.com/repo', public: false } }
  });
  fixture.projects[0].links = {
    github: { url: 'https://secret.example.com/private-yolo', public: false },
    live_demo: { url: 'https://secret.example.com/demo-yolo', public: false }
  };

  fixture.experience.push({
    id: 'secret-exp',
    title: { value: { id: 'SECRET_EXP', en: 'SECRET_EXP' }, public: false },
    institution: { value: 'SECRET_ORG', public: true },
    period: { value: '2025', public: true },
    type: { value: 'Internal', public: true },
    description: { value: 'SECRET_EXP_DESC', public: true },
    tags: { value: ['SECRET_TAG'], public: true }
  });

  fixture.skills.secret_group = {
    category: { value: 'SECRET_SKILL_CAT', public: false },
    description: { value: 'SECRET_SKILL_DESC', public: false },
    items: { value: ['SECRET_SKILL_ITEM'], public: false }
  };
  fixture.skills.programming.items = { value: ['SECRET_PROG_LEAK'], public: false };

  fixture.certifications.push({
    name: { value: { id: 'SECRET_CERT', en: 'SECRET_CERT' }, public: false },
    category: { value: 'Secret', public: true }
  });

  fixture.links.secret_link = {
    url: 'https://secret.example.com/internal',
    display: 'secret',
    public: false
  };

  const sanitized = filterPublicProfile(fixture);
  const serialized = JSON.stringify(sanitized);

  for (const sentinel of [
    'SECRET_PHONE_081234',
    'SECRET_NIM_999999',
    'SECRET_HEADLINE_ID',
    'SECRET_HEADLINE_EN',
    'SECRET_SUMMARY_EN',
    'SECRET_UNIV',
    'SECRET_PROJ',
    'SECRET_EXP',
    'SECRET_SKILL_CAT',
    'SECRET_SKILL_ITEM',
    'SECRET_PROG_LEAK',
    'SECRET_CERT',
    'https://secret.example.com/private-yolo',
    'https://secret.example.com/demo-yolo',
    'https://secret.example.com/internal'
  ]) {
    assert.ok(!serialized.includes(sentinel), `Private sentinel leaked after filterPublicProfile: ${sentinel}`);
  }

  assert.equal(sanitized.projects.length, rawProfile.projects.length, 'Hidden project should be filtered out');
  assert.equal(sanitized.experience.length, rawProfile.experience.length, 'Hidden experience should be filtered out');
  assert.equal(sanitized.education.length, rawProfile.education.length, 'Hidden education should be filtered out');
  assert.equal(sanitized.certifications.length, rawProfile.certifications.length, 'Hidden cert should be filtered out');
  assert.equal(Object.keys(sanitized.links).length, Object.keys(rawProfile.links).length, 'Hidden link should be omitted');
  assert.ok(!('github' in sanitized.projects[0].links), 'projects[0].links.github (public:false) should be removed');

  // Verify real built HTML (dist/index.html & dist/en/index.html) has zero public:false leakages
  for (const htmlFile of ['dist/index.html', 'dist/en/index.html']) {
    const html = fs.readFileSync(path.resolve(htmlFile), 'utf8');
    for (const priv of [rawProfile.identity.phone?.value, rawProfile.identity.student_id?.value]) {
      if (priv) assert.ok(!html.includes(priv), `Private identity value leaked into ${htmlFile}`);
    }
    const catalogMatch = html.match(/<script[^>]*id="project-catalog-data"[^>]*>([\s\S]*?)<\/script>/);
    assert.ok(catalogMatch, `Missing #project-catalog-data in ${htmlFile}`);
    const catalog = JSON.parse(catalogMatch[1]);
    assert.equal(catalog.length, rawProfile.projects.length, `Unexpected project count in ${htmlFile}`);
    const yolo = catalog.find((p) => p.triggerId === 'yolo');
    assert.equal(yolo?.repoUrl, null, `Expected yolo repoUrl null when public=false in ${htmlFile}`);
    assert.equal(yolo?.demoUrl, null, `Expected yolo demoUrl null when public=false in ${htmlFile}`);
    const partsbin = catalog.find((p) => p.triggerId === 'partsbin');
    assert.equal(partsbin?.repoUrl, null, `Expected partsbin repoUrl null when public=false in ${htmlFile}`);
  }

  console.log('ALL PUBLIC VISIBILITY FILTER TESTS PASSED!');
}

main();
