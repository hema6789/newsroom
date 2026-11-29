import { useState } from 'react';
import type { FormEvent } from 'react';
import { languageNames, taxonomySchema } from '@jagruthi/shared';
import type { Language, Taxonomy } from '@jagruthi/shared';
import { z } from 'zod';

type Collection = 'categories' | 'districts';
type Props = {
  categories: Taxonomy[];
  districts: Taxonomy[];
  disabled: boolean;
  save: (collection: Collection, item: Taxonomy) => Promise<boolean>;
};

const labels = z.string().trim().min(1).max(120);
const inputSchema = taxonomySchema.extend({ slug: taxonomySchema.shape.slug.max(80), en: labels, te: labels, hi: labels });

export function TaxonomyManager({ categories, districts, disabled, save }: Props) {
  const [collection, setCollection] = useState<Collection>('categories');
  const [selected, setSelected] = useState('');
  const [feedback, setFeedback] = useState('');
  const records = collection === 'categories' ? categories : districts;
  const item = records.find(({ slug }) => slug === selected);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = inputSchema.safeParse(Object.fromEntries(fields));
    if (!parsed.success) {
      setFeedback('Use an identifier with lowercase letters, digits or hyphens and enter a name in each language.');
      return;
    }
    if (await save(collection, parsed.data)) {
      setSelected(parsed.data.slug);
      setFeedback('Saved.');
    }
  }

  return <section id="taxonomy" className="panel mt-5">
    <h2>Categories and districts</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Collection<select value={collection} onChange={(event) => {
        setCollection(event.target.value as Collection);
        setSelected('');
        setFeedback('');
      }}><option value="categories">Categories</option><option value="districts">Districts</option></select></label>
      <label>Record<select value={selected} onChange={(event) => {
        setSelected(event.target.value);
        setFeedback('');
      }}><option value="">Add a new record</option>
        {records.map(({ slug, en }) => <option key={slug} value={slug}>{en}</option>)}
      </select></label>
    </div>
    <form key={`${collection}-${selected}`} onSubmit={submit}>
      <label>Identifier<input name="slug" key={selected} defaultValue={item?.slug ?? ''} readOnly={Boolean(item)}
        required pattern="[a-z0-9\-]{1,80}" maxLength={80} /></label>
      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.entries(languageNames) as [Language, string][]).map(([language, name]) =>
          <label key={language} lang={language}>{name}<input name={language} defaultValue={item?.[language] ?? ''} maxLength={120} required /></label>
        )}
      </div>
      <button disabled={disabled}>Save record</button>
      {feedback && <p role="status">{feedback}</p>}
    </form>
  </section>;
}
