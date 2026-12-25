// The model picker, driven as a reader drives it.
import type { Page } from 'playwright';

/** Picks a model by typing its name, as a reader would. */
export async function pickModel(page: Page, name: string): Promise<void> {
	await page.getByRole('button', { name: /^Model: (?!Choose model)/ }).click();
	await page.getByRole('combobox', { name: 'Search models' }).fill(name);
	await page.getByRole('option', { name: new RegExp(`^${name}`) }).waitFor();
	await page.getByRole('combobox', { name: 'Search models' }).press('Enter');
	await page.getByRole('button', { name: `Model: ${name}`, exact: true }).waitFor();
	await closePicker(page);
}

/** The picker stays open after a pick, for the effort levels. */
export async function closePicker(page: Page): Promise<void> {
	await page.keyboard.press('Escape');
	await page.getByRole('combobox', { name: 'Search models' }).waitFor({ state: 'hidden' });
}
