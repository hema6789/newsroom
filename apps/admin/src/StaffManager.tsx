import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export const roleSchema = z.enum(['reporter', 'editor', 'translator', 'advertiser', 'admin', 'super_admin']);
const staffList = z.object({ user_id: z.uuid(), email: z.string().nullable(), role: roleSchema }).array();

export function StaffManager({ client, superAdmin, currentUser }: {
  client: SupabaseClient; superAdmin: boolean; currentUser: string;
}) {
  const [people, setPeople] = useState<z.infer<typeof staffList>>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    void client.rpc('list_newsroom_staff').then(({ data, error }) => {
      if (!active) return;
      const parsed = staffList.safeParse(data);
      if (error || !parsed.success) setFeedback('Unable to load newsroom staff.');
      else setPeople(parsed.data);
    });
    return () => { active = false; };
  }, [client, reload]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = z.email().safeParse(email.trim());
    if (!address.success) {
      setFeedback('Enter the email of an existing confirmed user.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const { error } = await client.rpc('manage_newsroom_staff', { p_email: address.data, p_role: role || null });
      if (error) {
        setFeedback('Could not change staff access. Check the account and your role.');
        return;
      }
      setFeedback('Staff access updated.');
      setReload((value) => value + 1);
    } catch {
      setFeedback('Unable to reach the staff service.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel mt-5" id="staff">
    <h2>Staff and roles</h2>
    <ul className="grid gap-1">{people.map((person) => <li key={person.user_id}>
      {person.email && person.user_id !== currentUser && (superAdmin || !['admin', 'super_admin'].includes(person.role))
        ? <button className="article-row" onClick={() => { setEmail(person.email ?? ''); setRole(person.role); }}>
          {person.email} · {person.role.replace('_', ' ')}
        </button> : <span>{person.email ?? person.user_id} · {person.role.replace('_', ' ')}</span>}
    </li>)}</ul>
    <form onSubmit={save}>
      <label>Confirmed account email<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required /></label>
      <label>Access<select value={role} onChange={(event) => setRole(event.target.value)}>
        <option value="">Remove newsroom access</option>
        {roleSchema.options.filter((option) => superAdmin || !['admin', 'super_admin'].includes(option)).map((option) =>
          <option key={option} value={option}>{option.replace('_', ' ')}</option>)}
      </select></label>
      <button disabled={busy}>Update staff access</button>
    </form>
    {feedback && <p role="status">{feedback}</p>}
  </section>;
}
