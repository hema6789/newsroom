export const languages = ['te', 'en', 'hi'] as const;
export const editorialActions = ['submit', 'approve', 'publish'] as const;
export const editorialStatuses = ['draft', 'review', 'approved', 'scheduled', 'published', 'rejected', 'archived', 'retracted'] as const;
export type Language = typeof languages[number];
export type Action = typeof editorialActions[number];
export type EditorialStatus = typeof editorialStatuses[number];
