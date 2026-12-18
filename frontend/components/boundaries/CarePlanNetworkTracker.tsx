'use client';

import { useState } from 'react';
import { useRelationshipStore, type NetworkContact } from '@/state/useRelationshipStore';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';

const ROLE_LABEL: Record<NetworkContact['role'], string> = {
  ally: 'Support Ally',
  accountability: 'Accountability Partner',
  professional: 'Professional / Clinician',
  trusted: 'Trusted Contact',
};

const RELATIONSHIP_OPTIONS = [
  'Friend', 'Parent', 'Sibling', 'Child', 'Partner / Spouse', 'Cousin', 'Aunt / Uncle',
  'Grandparent', 'Therapist / Clinician', 'Doctor', 'Case Manager', 'Colleague', 'Neighbor', 'Mentor', 'Other',
];

export function CarePlanNetworkTracker() {
  const { contacts, addContact, updateContact, deleteContact, boundaries } = useRelationshipStore();
  const [isAdding, setIsAdding] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<NetworkContact['role']>('ally');
  const [relationship, setRelationship] = useState('');
  const [relationshipOther, setRelationshipOther] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [boundaryNotes, setBoundaryNotes] = useState('');
  const [appliedBoundaryIds, setAppliedBoundaryIds] = useState<string[]>([]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;
    addContact({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      role,
      relationship: relationship === 'Other' ? (relationshipOther.trim() || 'Other') : relationship,
      relationshipOther: relationship === 'Other' ? relationshipOther.trim() : undefined,
      contactInfo: contactInfo.trim(),
      boundaryNotes: boundaryNotes.trim(),
      activeInCarePlan: true,
      appliedBoundaryIds: [...appliedBoundaryIds],
    });
    setFirstName('');
    setLastName('');
    setRelationship('');
    setRelationshipOther('');
    setContactInfo('');
    setBoundaryNotes('');
    setAppliedBoundaryIds([]);
    setIsAdding(false);
  };

  const toggleAppliedBoundary = (id: string) => {
    setAppliedBoundaryIds((prev) =>
      prev.includes(id) ? prev.filter((bid) => bid !== id) : [...prev, id]
    );
  };


  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Care Plan Support Network</h2>
          <p className="text-xs text-slate-400">Track allies and professionals involved in your self-created support plan.</p>
        </div>
        <Button size="sm" onClick={() => setIsAdding(!isAdding)}>
          {isAdding ? 'Cancel' : '+ Add Contact'}
        </Button>
      </div>

      {isAdding && (
        <Card title="Add Care Plan Contact" padded glow>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">First Name</label>
                <Input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="e.g. Alex"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Last Name</label>
                <Input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="e.g. Rivera"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Role in Care Plan</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as NetworkContact['role'])}
                className="w-full rounded-lg border border-edge bg-panel px-2.5 py-2 text-xs text-slate-200 hw-focus"
              >
                <option value="ally">Support Ally</option>
                <option value="accountability">Accountability Partner</option>
                <option value="professional">Professional / Clinician</option>
                <option value="trusted">Trusted Contact</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Relationship</label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full rounded-lg border border-edge bg-panel px-2.5 py-2 text-xs text-slate-200 hw-focus"
              >
                <option value="">Choose a relationship</option>
                <option value="Friend">Friend</option>
                <option value="Parent">Parent</option>
                <option value="Sibling">Sibling</option>
                <option value="Child">Child</option>
                <option value="Partner / Spouse">Partner / Spouse</option>
                <option value="Cousin">Cousin</option>
                <option value="Aunt / Uncle">Aunt / Uncle</option>
                <option value="Grandparent">Grandparent</option>
                <option value="Therapist / Clinician">Therapist / Clinician</option>
                <option value="Doctor">Doctor</option>
                <option value="Case Manager">Case Manager</option>
                <option value="Colleague">Colleague</option>
                <option value="Neighbor">Neighbor</option>
                <option value="Mentor">Mentor</option>
                <option value="Other">Other</option>
              </select>
              {relationship === 'Other' && (
                <div className="mt-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">Please describe</label>
                  <Input
                    value={relationshipOther}
                    onChange={(e) => setRelationshipOther(e.target.value)}
                    placeholder="e.g. Former roommate"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Contact Info / Method</label>
              <Input
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="Phone, email, or preferred meetup"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Boundary / Communication Notes</label>
              <textarea
                value={boundaryNotes}
                onChange={(e) => setBoundaryNotes(e.target.value)}
                placeholder="e.g. Contact only for scheduled check-ins or emergencies"
                rows={2}
                className="w-full rounded-lg border border-edgesoft bg-panelsoft p-3 text-sm text-slate-200 hw-focus"
              />
            </div>
            <div className="border border-edge/60 rounded-lg bg-panelsoft/40 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">
                Boundaries to use with {firstName || 'this person'}
              </p>
              <p className="text-xs text-slate-500 mb-2">
                Pick the boundaries you want to remember when interacting with them. They appear on this card and when you log an interaction.
              </p>
              <div className="flex flex-wrap gap-2">
                {boundaries
                  .filter((b) => b.active)
                  .map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      role="checkbox"
                      aria-checked={appliedBoundaryIds.includes(b.id)}
                      onClick={() => toggleAppliedBoundary(b.id)}
                      className={[
                        'flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors',
                        appliedBoundaryIds.includes(b.id)
                          ? 'bg-signal-500/15 border-signal-500/50 text-signal-300'
                          : 'bg-panelsoft border-edge text-slate-300 hover:bg-panelsoft/60',
                      ].join(' ')}
                    >
                      <input
                        type="checkbox"
                        checked={appliedBoundaryIds.includes(b.id)}
                        onChange={() => toggleAppliedBoundary(b.id)}
                        className="h-4 w-4 shrink-0 accent-signal-500"
                        readOnly
                      />
                      {b.title}
                    </button>
                  ))}
              </div>
              {boundaries.filter((b) => b.active).length === 0 && (
                <p className="text-xs text-slate-500 mt-2">No active boundaries yet. Add one in the Boundaries section above.</p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setIsAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Save Contact
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {contacts.map((c) => {
          const applied = boundaries.filter((b) => c.appliedBoundaryIds.includes(b.id));
          const name = `${c.firstName} ${c.lastName}`.trim();
          return (
            <Card key={c.id} padded className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">{name}</p>
                    <Badge tone={c.activeInCarePlan ? 'win' : 'neutral'}>{ROLE_LABEL[c.role]}</Badge>
                    {c.relationship && <Badge tone="signal">{c.relationship}</Badge>}
                  </div>
                  <Badge tone={c.activeInCarePlan ? 'signal' : 'neutral'}>{c.activeInCarePlan ? 'Active in Plan' : 'Paused in Plan'}</Badge>
                </div>
                {c.contactInfo && (
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs text-signal-400 font-mono truncate">📞 {c.contactInfo}</p>
                    <div className="flex shrink-0 gap-1.5">
                      <a
                        href={`tel:${encodeURIComponent(c.contactInfo)}`}
                        className="rounded-lg border border-edgesoft bg-panelsoft px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-signal-500/50"
                      >
                        Call
                      </a>
                      <a
                        href={`sms:${encodeURIComponent(c.contactInfo)}`}
                        className="rounded-lg border border-edgesoft bg-panelsoft px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-signal-500/50"
                      >
                        Text
                      </a>
                    </div>
                  </div>
                )}
                {c.boundaryNotes && (
                  <p className="text-xs text-slate-300 leading-relaxed mb-3">Note: {c.boundaryNotes}</p>
                )}
                {applied.length > 0 && (
                  <div className="mb-3">
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                      Boundaries to use with {c.firstName}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {applied.map((b) => (
                        <span key={b.id} className="rounded-md border border-edge/60 bg-panelsoft/50 px-2 py-1 text-[10px] text-slate-300">
                          {b.title}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between border-t border-edge/50 pt-3">
                <button
                  type="button"
                  onClick={() => updateContact(c.id, { activeInCarePlan: !c.activeInCarePlan })}
                  className="text-xs font-medium text-signal-400 hover:text-signal-300"
                >
                  {c.activeInCarePlan ? 'Active in Plan' : 'Paused in Plan'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteContact(c.id)}
                  className="text-xs font-medium text-alarm hover:text-alarm/80"
                >
                  Remove
                </button>
              </div>
            </Card>
          );
        })}
        {contacts.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-edge p-8 text-center text-xs text-slate-500">
            No contacts added to your care network yet. Click &quot;+ Add Contact&quot; above.
          </div>
        )}
      </div>
    </div>
  );
}
