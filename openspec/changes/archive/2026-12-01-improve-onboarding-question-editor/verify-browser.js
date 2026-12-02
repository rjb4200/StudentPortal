// Load with Playwright's run-code tool against serve-browser-fixtures.mjs.
async (page) => {
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  await page.goto('http://127.0.0.1:9040/');
  await page.evaluate(() => fetch('/fixture-control', { method: 'POST', body: JSON.stringify({ reset: true }) }));
  await page.reload();
  const row = page.getByRole('article', { name: 'Patient Confidentiality', exact: true });
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  check(await page.getByRole('region', { name: /Answer \d/ }).count() === 3, 'Inactive answer lost during edit');
  await page.getByLabel('Question title', { exact: true }).fill('Unsaved preview title');
  const before = await page.evaluate(async () => (await (await fetch('/fixture-state')).json()).calls.length);
  await page.getByRole('button', { name: 'Preview as student', exact: true }).click();
  await page.getByRole('button', { name: 'Next question', exact: true }).click();
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Choice 2', exact: false }).click();
    await page.getByRole('button', { name: 'Submit selection', exact: true }).click();
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Choice 1', exact: false }).click();
  await page.getByRole('button', { name: 'Submit selection', exact: true }).click();
  await page.getByRole('heading', { name: 'Correct!', exact: true }).waitFor();
  check(before === await page.evaluate(async () => (await (await fetch('/fixture-state')).json()).calls.length), 'Preview caused network side effects');
  await page.getByRole('button', { name: 'Back to editing', exact: true }).click();
  check(await page.getByLabel('Question title', { exact: true }).inputValue() === 'Unsaved preview title', 'Preview discarded the draft');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Discard changes', exact: true }).click();

  await page.getByRole('article', { name: 'Uniform & Appearance', exact: true }).getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Upload image for answer 1', { exact: true }).setInputFiles({
    name: 'pixel.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yN2kAAAAASUVORK5CYII=', 'base64'),
  });
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  check(await page.getByLabel('Question title', { exact: true }).inputValue() === 'Patient Confidentiality', 'Late upload contaminated another question');
  check(await page.getByLabel('Answer text', { exact: true }).count() === 3, 'Question answer context drift');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('button', { name: '+ Add question', exact: true }).first().click();
  await page.getByRole('button', { name: 'Preview as student', exact: true }).click();
  check(await page.getByLabel('Question title', { exact: true }).getAttribute('aria-invalid') === 'true', 'Incomplete preview did not validate content');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.evaluate(async () => {
    await fetch('/fixture-delete/fixture-0', { method: 'POST' });
    await fetch('/fixture-delete/fixture-1', { method: 'POST' });
  });
  await page.reload();
  await page.getByRole('heading', { name: 'Build your first question', exact: true }).waitFor();
  check(await page.getByRole('button', { name: '+ Add question', exact: true }).count() === 2, 'Empty library has no create action');
  return { passed: ['preview isolation after repeated failures and success', 'unsaved preview content', 'late upload isolation', 'incomplete preview validation', 'empty library'] };
}
