import { z } from 'zod';

export const ClinicalNoteSchema = z.object({
	title: z.string().trim().max(200, 'Use at most 200 characters.'),
	body: z
		.string()
		.min(1, 'Enter the clinical note.')
		.max(100000, 'Use at most 100,000 characters.')
		.refine((value) => value.trim().length > 0, 'Enter the clinical note.')
});

export const NoteReasonSchema = z.object({
	reason: z.string().trim().min(1, 'Enter a reason.').max(1000, 'Use at most 1,000 characters.')
});

export function noteContent(input: { title: string; body: string }): ClinicalNoteContent {
	const data = ClinicalNoteSchema.parse(input);
	return { title: data.title || null, body: data.body };
}
