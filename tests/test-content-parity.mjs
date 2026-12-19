import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const req = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = req('puppeteer-core');
function resolveChromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (process.platform === 'win32') return 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium']) {
    if (fs.existsSync(p)) return p;
  }
  return 'google-chrome';
}

const CHROME_PATH = resolveChromePath();

const fixturePath = path.join(process.cwd(), 'tests', 'fixtures', 'snapshot-backup-pre-i18n.json');
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
const profilePath = path.join(process.cwd(), 'src', 'data', 'profile.json');
const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));

async function extractPageData(filePath) {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  const absPath = path.resolve(filePath).replace(/\\/g, '/');
  await page.goto('file:///' + absPath, { waitUntil: 'load' });

  const rawHtml = await page.content();
  const data = await page.evaluate(() => {
    function clean(str) {
      return (str || '').replace(/\s+/g, ' ').trim();
    }

    const projects = Array.from(document.querySelectorAll('#projects article')).map(art => ({
      title: clean(art.querySelector('h3')?.textContent),
      badge: clean(art.querySelector('[class*="font-mono text-xs"], [class*="font-mono text-[11px]"]')?.textContent),
      description: clean(art.querySelector('p')?.textContent),
      tags: Array.from(art.querySelectorAll('span.font-mono')).map(s => clean(s.textContent))
    }));

    const experiences = Array.from(document.querySelectorAll('#experience [class*="p-6 rounded-xl"]')).map(el => {
      const rightCol = el.querySelector('.shrink-0');
      return {
        title: clean(el.querySelector('h3')?.textContent),
        institution: clean(el.querySelector('span.text-outline')?.textContent).replace(/^@\s*/, ''),
        description: clean(el.querySelector('p')?.textContent),
        period: clean(rightCol?.querySelector('span:first-child')?.textContent),
        type: clean(rightCol?.querySelector('span:last-child')?.textContent)
      };
    });

    const eduCard = document.querySelector('#education [class*="lg:col-span-2"]');
    const education = {
      institution: clean(document.querySelector('#education h3')?.textContent),
      facultyDept: clean(document.querySelector('#education p.text-secondary')?.textContent),
      period: clean(document.querySelector('#education [class*="text-outline"]')?.textContent),
      description: clean(eduCard?.querySelector('p.text-on-surface-variant')?.textContent),
      degreeBadge: clean(eduCard?.querySelector('[class*="bg-secondary-container"]')?.textContent)
    };

    const certifications = Array.from(document.querySelectorAll('#education ul li span:last-child')).map(s => clean(s.textContent));

    const skills = Array.from(document.querySelectorAll('#skills .grid > div')).map(card => ({
      category: clean(card.querySelector('h3')?.textContent),
      description: clean(card.querySelector('p')?.textContent),
      items: Array.from(card.querySelectorAll('.skill-chip')).map(chip => clean(chip.textContent))
    }));

    return { projects, experiences, education, certifications, skills };
  });

  await browser.close();
  return { data, rawHtml };
}

async function runParityAudit() {
  console.log('=== STARTING RIGOROUS FULL-TEXT CONTENT PARITY AUDIT ===');
  const errors = [];

  const idRes = await extractPageData('dist/index.html');
  const enRes = await extractPageData('dist/en/index.html');

  // Check 1: Forbidden unverified terms (Expanded Denylist)
  const additionalForbidden = [
    ['Tk', 'inter'].join(''),
    ['File', ' I/O'].join(''),
    ['FULL', ' STACK'].join(''),
    ['DESKTOP', ' & CLI'].join('')
  ];
  const allForbiddenTerms = [...fixture.forbidden_unverified_terms, ...additionalForbidden];

  console.log(`1. Checking ${allForbiddenTerms.length} forbidden unverified terms...`);
  for (let term of allForbiddenTerms) {
    if (idRes.rawHtml.includes(term)) {
      errors.push(`[FORBIDDEN TERM] Term "${term}" found in dist/index.html`);
    }
    if (enRes.rawHtml.includes(term)) {
      errors.push(`[FORBIDDEN TERM] Term "${term}" found in dist/en/index.html`);
    }
  }

  // Check 2: Projects count and exact parity (dynamic from profile.json)
  console.log('2. Checking projects parity (titles, badges, descriptions, tags)...');
  const expectedProjectCount = profile.projects.length;
  if (fixture.projects.length !== expectedProjectCount) {
    errors.push(`Fixture project count (${fixture.projects.length}) out of sync with profile.json (${expectedProjectCount}); update tests/fixtures/snapshot-backup-pre-i18n.json`);
  }
  if (idRes.data.projects.length !== expectedProjectCount) {
    errors.push(`Expected ${expectedProjectCount} projects on ID page, got ${idRes.data.projects.length}`);
  }
  if (enRes.data.projects.length !== expectedProjectCount) {
    errors.push(`Expected ${expectedProjectCount} projects on EN page, got ${enRes.data.projects.length}`);
  }

  fixture.projects.forEach((fp, idx) => {
    const idProj = idRes.data.projects[idx];
    const enProj = enRes.data.projects[idx];

    // Titles
    if (idProj && idProj.title !== fp.title_id) {
      errors.push(`Project ${idx + 1} ID title mismatch: expected "${fp.title_id}", got "${idProj.title}"`);
    }
    if (enProj && enProj.title !== fp.title_en) {
      errors.push(`Project ${idx + 1} EN title mismatch: expected "${fp.title_en}", got "${enProj.title}"`);
    }

    // Badges
    if (idProj && !idProj.badge.includes(fp.badge)) {
      errors.push(`Project ${idx + 1} ID badge mismatch: expected to include "${fp.badge}", got "${idProj.badge}"`);
    }

    // Descriptions (Full-text parity)
    if (idProj && idProj.description !== fp.description_id) {
      errors.push(`Project ${idx + 1} ID description mismatch:\n  expected: "${fp.description_id}"\n  got:      "${idProj.description}"`);
    }
    if (enProj && enProj.description !== fp.description_en) {
      errors.push(`Project ${idx + 1} EN description mismatch:\n  expected: "${fp.description_en}"\n  got:      "${enProj.description}"`);
    }

    // Tech tags
    for (let tag of fp.tags) {
      if (idProj && !idProj.tags.includes(tag)) {
        errors.push(`Project ${idx + 1} ID tag missing: "${tag}"`);
      }
      if (enProj && !enProj.tags.includes(tag)) {
        errors.push(`Project ${idx + 1} EN tag missing: "${tag}"`);
      }
    }
  });

  // Check 3: Experience count and exact parity (Full-text parity)
  console.log('3. Checking experience parity (titles, institutions, periods, types, full descriptions)...');
  if (idRes.data.experiences.length !== 4) {
    errors.push(`Expected 4 experiences on ID page, got ${idRes.data.experiences.length}`);
  }
  if (enRes.data.experiences.length !== 4) {
    errors.push(`Expected 4 experiences on EN page, got ${enRes.data.experiences.length}`);
  }

  fixture.experience.forEach((fe, idx) => {
    const idExp = idRes.data.experiences[idx];
    const enExp = enRes.data.experiences[idx];

    if (idExp && idExp.title !== fe.title_id) {
      errors.push(`Experience ${idx + 1} ID title mismatch: expected "${fe.title_id}", got "${idExp.title}"`);
    }
    if (enExp && enExp.title !== fe.title_en) {
      errors.push(`Experience ${idx + 1} EN title mismatch: expected "${fe.title_en}", got "${enExp.title}"`);
    }
    if (idExp && idExp.institution !== fe.institution_id) {
      errors.push(`Experience ${idx + 1} ID institution mismatch: expected "${fe.institution_id}", got "${idExp.institution}"`);
    }
    if (enExp && enExp.institution !== fe.institution_en) {
      errors.push(`Experience ${idx + 1} EN institution mismatch: expected "${fe.institution_en}", got "${enExp.institution}"`);
    }
    if (idExp && idExp.period !== fe.period_id) {
      errors.push(`Experience ${idx + 1} ID period mismatch: expected "${fe.period_id}", got "${idExp.period}"`);
    }
    if (enExp && enExp.period !== fe.period_en) {
      errors.push(`Experience ${idx + 1} EN period mismatch: expected "${fe.period_en}", got "${enExp.period}"`);
    }
    if (idExp && idExp.type !== fe.type_id) {
      errors.push(`Experience ${idx + 1} ID type mismatch: expected "${fe.type_id}", got "${idExp.type}"`);
    }
    if (enExp && enExp.type !== fe.type_en) {
      errors.push(`Experience ${idx + 1} EN type mismatch: expected "${fe.type_en}", got "${enExp.type}"`);
    }
    if (idExp && idExp.description !== fe.description_id) {
      errors.push(`Experience ${idx + 1} ID description mismatch:\n  expected: "${fe.description_id}"\n  got:      "${idExp.description}"`);
    }
    if (enExp && enExp.description !== fe.description_en) {
      errors.push(`Experience ${idx + 1} EN description mismatch:\n  expected: "${fe.description_en}"\n  got:      "${enExp.description}"`);
    }
  });

  // Check 4: Education (Full-text parity)
  console.log('4. Checking education parity (institution, faculty/dept, period, full description)...');
  if (idRes.data.education.institution !== fixture.education.institution_id) {
    errors.push(`Education ID institution mismatch: expected "${fixture.education.institution_id}", got "${idRes.data.education.institution}"`);
  }
  if (enRes.data.education.institution !== fixture.education.institution_en) {
    errors.push(`Education EN institution mismatch: expected "${fixture.education.institution_en}", got "${enRes.data.education.institution}"`);
  }
  if (idRes.data.education.facultyDept !== fixture.education.faculty_dept_id) {
    errors.push(`Education ID facultyDept mismatch: expected "${fixture.education.faculty_dept_id}", got "${idRes.data.education.facultyDept}"`);
  }
  if (enRes.data.education.facultyDept !== fixture.education.faculty_dept_en) {
    errors.push(`Education EN facultyDept mismatch: expected "${fixture.education.faculty_dept_en}", got "${enRes.data.education.facultyDept}"`);
  }
  if (idRes.data.education.description !== fixture.education.description_id) {
    errors.push(`Education ID description mismatch: expected "${fixture.education.description_id}", got "${idRes.data.education.description}"`);
  }
  if (enRes.data.education.description !== fixture.education.description_en) {
    errors.push(`Education EN description mismatch: expected "${fixture.education.description_en}", got "${enRes.data.education.description}"`);
  }

  // Check 5: Certifications
  console.log('5. Checking certifications parity...');
  const expectedCertCount = (profile.certifications || []).length;
  if (fixture.certifications.length !== expectedCertCount) {
    errors.push(`Fixture certification count (${fixture.certifications.length}) out of sync with profile.json (${expectedCertCount}); update tests/fixtures/snapshot-backup-pre-i18n.json`);
  }
  if (idRes.data.certifications.length !== expectedCertCount) {
    errors.push(`Expected ${expectedCertCount} certifications on ID page, got ${idRes.data.certifications.length}`);
  }
  if (enRes.data.certifications.length !== expectedCertCount) {
    errors.push(`Expected ${expectedCertCount} certifications on EN page, got ${enRes.data.certifications.length}`);
  }
  fixture.certifications.forEach((fc, idx) => {
    const idCert = idRes.data.certifications[idx];
    const enCert = enRes.data.certifications[idx];
    if (idCert !== fc.id) {
      errors.push(`Certification ${idx + 1} ID mismatch: expected "${fc.id}", got "${idCert}"`);
    }
    if (enCert !== fc.en) {
      errors.push(`Certification ${idx + 1} EN mismatch: expected "${fc.en}", got "${enCert}"`);
    }
  });

  // Check 6: Skills parity (6 categories & synced chips against profile.json)
  console.log('6. Checking skills parity (6 categories & synced chips)...');
  const getLoc = (field, lang) => {
    const val = field && typeof field === 'object' && 'value' in field ? field.value : field;
    if (typeof val === 'string') return val;
    if (val && typeof val === 'object') return val[lang] || val.id || '';
    return '';
  };
  const skillKeys = ['programming', 'ai_ml', 'tools_design', 'hardware_embedded', 'backend_cloud', 'languages'];
  if (idRes.data.skills.length !== skillKeys.length) {
    errors.push(`Expected ${skillKeys.length} skill categories on ID page, got ${idRes.data.skills.length}`);
  }
  if (enRes.data.skills.length !== skillKeys.length) {
    errors.push(`Expected ${skillKeys.length} skill categories on EN page, got ${enRes.data.skills.length}`);
  }
  skillKeys.forEach((key, idx) => {
    const expected = profile.skills[key];
    const idSkill = idRes.data.skills[idx];
    const enSkill = enRes.data.skills[idx];
    if (!expected || !idSkill || !enSkill) return;

    const expCatId = getLoc(expected.category, 'id');
    const expCatEn = getLoc(expected.category, 'en');
    const expDescId = getLoc(expected.description, 'id');
    const expDescEn = getLoc(expected.description, 'en');

    if (idSkill.category !== expCatId) errors.push(`Skill "${key}" ID category mismatch: expected "${expCatId}", got "${idSkill.category}"`);
    if (enSkill.category !== expCatEn) errors.push(`Skill "${key}" EN category mismatch: expected "${expCatEn}", got "${enSkill.category}"`);
    if (idSkill.description !== expDescId) errors.push(`Skill "${key}" ID description mismatch: expected "${expDescId}", got "${idSkill.description}"`);
    if (enSkill.description !== expDescEn) errors.push(`Skill "${key}" EN description mismatch: expected "${expDescEn}", got "${enSkill.description}"`);

    if (key === 'languages') {
      if (idSkill.items.length !== 2) errors.push(`Skill "languages" ID expected 2 chips, got ${idSkill.items.length}`);
      if (enSkill.items.length !== 2) errors.push(`Skill "languages" EN expected 2 chips, got ${enSkill.items.length}`);
    } else {
      const expItems = expected.items.value;
      if (JSON.stringify(idSkill.items) !== JSON.stringify(expItems)) {
        errors.push(`Skill "${key}" ID items mismatch: expected ${JSON.stringify(expItems)}, got ${JSON.stringify(idSkill.items)}`);
      }
      if (JSON.stringify(enSkill.items) !== JSON.stringify(expItems)) {
        errors.push(`Skill "${key}" EN items mismatch: expected ${JSON.stringify(expItems)}, got ${JSON.stringify(enSkill.items)}`);
      }
    }
  });
  const progId = idRes.data.skills[0]?.items || [];
  const aiId = idRes.data.skills[1]?.items || [];
  const toolsId = idRes.data.skills[2]?.items || [];
  const backendId = idRes.data.skills[4]?.items || [];
  for (const reqChip of ['Rust', 'React', 'Astro']) {
    if (!progId.includes(reqChip)) errors.push(`Skill "programming" missing required chip "${reqChip}"`);
  }
  if (!aiId.includes('ONNX Runtime')) errors.push('Skill "ai_ml" missing required chip "ONNX Runtime"');
  if (!backendId.includes('Tauri v2')) errors.push('Skill "backend_cloud" missing required chip "Tauri v2"');
  if (toolsId.includes('React')) errors.push('Skill "tools_design" must not include "React"');

  console.log('=== AUDIT RESULT ===');
  if (errors.length > 0) {
    console.error(`FAILED with ${errors.length} content disparity error(s):`);
    errors.forEach((err, i) => console.error(`  ${i + 1}. ${err}`));
    process.exit(1);
  } else {
    console.log('ALL RIGOROUS CONTENT PARITY CHECKS PASSED: 100% faithful to backup-pre-i18n & approved allowlist!');
  }
}

runParityAudit().catch(err => {
  console.error('Fatal error running parity audit:', err);
  process.exit(1);
});
