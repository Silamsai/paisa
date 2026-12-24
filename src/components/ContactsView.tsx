import { useContext, useMemo, useRef, useState } from 'react';
import {
  Contact as ContactIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PersonAvatar } from './PersonAvatar';
import { canPickContacts, parseVcf, pickPhoneContacts, type ImportedPerson } from '../lib/contactImport';
import { ContactPhotosContext, personKey, shrinkPhoto, type ContactPhotos } from '../lib/contactPhotos';
import { formatDisplayDate, formatINR } from '../lib/upi';
import {
  CATEGORIES,
  CONTACT_TYPE_LABELS,
  type Contact,
  type ContactType,
  type Transaction,
} from '../types/finance';
import type { ContactInput } from '../lib/firestoreService';

interface ContactsViewProps {
  contacts: Contact[];
  transactions: Transaction[];
  onCreateContact: (input: ContactInput) => Promise<void>;
  onUpdateContact: (id: string, input: ContactInput) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  onImportContacts: (items: ContactInput[]) => Promise<number>;
  onSavePhotos: (changes: ContactPhotos) => void;
  onOpenNew: (defaults?: Partial<Transaction>) => void;
}

const EMPTY_FORM: ContactInput = {
  name: '',
  upiId: '',
  type: 'person',
  category: 'Family & Friends',
  notes: '',
};

function cleanPhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits.slice(-10);
}

function extractPhoneFromNotes(notes: string): string {
  const match = notes.match(/(\+?\d[\d\s-]{8,14}\d)/);
  if (!match) return '';
  return cleanPhoneNumber(match[1]);
}

export function ContactsView({
  contacts,
  transactions,
  onCreateContact,
  onUpdateContact,
  onDeleteContact,
  onImportContacts,
  onSavePhotos,
  onOpenNew,
}: ContactsViewProps) {
  const vcfInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const photos = useContext(ContactPhotosContext);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ContactType>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ContactInput>(EMPTY_FORM);
  const [phoneInput, setPhoneInput] = useState('');
  const [photo, setPhoto] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const supportsContactPicker = canPickContacts();

  const statsByContact = useMemo(() => {
    const map = new Map<
      string,
      { sent: number; received: number; pendingPay: number; pendingReceive: number; count: number; lastDate: string }
    >();
    for (const tx of transactions) {
      const key = tx.contactId || `name:${tx.payeeName.toLowerCase()}`;
      const existing = map.get(key) || {
        sent: 0,
        received: 0,
        pendingPay: 0,
        pendingReceive: 0,
        count: 0,
        lastDate: '',
      };
      if (tx.status === 'completed') {
        if (tx.direction === 'sent') existing.sent += tx.amount;
        else existing.received += tx.amount;
      } else {
        if (tx.direction === 'sent') existing.pendingPay += tx.amount;
        else existing.pendingReceive += tx.amount;
      }
      existing.count += 1;
      if (tx.date > existing.lastDate) existing.lastDate = tx.date;
      map.set(key, existing);
    }
    return map;
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => {
        if (typeFilter !== 'all' && c.type !== typeFilter) return false;
        if (q && !`${c.name} ${c.upiId} ${c.category} ${c.notes}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [contacts, search, typeFilter]);

  /** Saves new people, and adds photos to the ones already here. */
  const importPeople = async (people: ImportedPerson[]) => {
    const known = new Set(contacts.map((c) => personKey(c.name)));
    const newItems: ContactInput[] = [];
    const newPhotos: ContactPhotos = {};
    for (const person of people) {
      const name = person.name.trim().slice(0, 80);
      const key = personKey(name);
      if (!key) continue;
      if (person.photo && !newPhotos[key]) {
        try {
          newPhotos[key] =
            typeof person.photo === 'string' ? person.photo : await shrinkPhoto(person.photo);
        } catch {
          // A picture this browser can't read: the person is still imported
        }
      }
      if (known.has(key)) continue;
      known.add(key);
      const digits = cleanPhoneNumber(person.phone);
      newItems.push({
        ...EMPTY_FORM,
        name,
        notes: digits.length === 10 ? `Phone: +91 ${digits}` : person.phone ? `Phone: ${person.phone}` : '',
      });
    }

    const photoCount = Object.keys(newPhotos).length;
    if (newItems.length === 0 && photoCount === 0) {
      setImportNotice('Nothing new to add. These people are already in Paisa.');
      return;
    }
    const added = newItems.length > 0 ? await onImportContacts(newItems) : 0;
    let photoText = `${photoCount} ${photoCount === 1 ? 'photo' : 'photos'} found.`;
    try {
      onSavePhotos(newPhotos);
    } catch {
      photoText = "This device is out of space, so the photos weren't saved.";
    }
    setImportNotice(`${added} new ${added === 1 ? 'person' : 'people'} added. ${photoText}`);
  };

  const runImport = async (getPeople: () => Promise<ImportedPerson[]>, failure: string) => {
    setImportNotice(null);
    setImporting(true);
    try {
      const people = await getPeople();
      if (people.length > 0) await importPeople(people);
    } catch (err) {
      console.error('Contact import failed:', err);
      setImportNotice(failure);
    } finally {
      setImporting(false);
    }
  };

  const handleVcfFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void runImport(async () => {
      const people = parseVcf(await file.text());
      if (people.length === 0) setImportNotice('No contacts found in that file.');
      return people;
    }, "Couldn't import that file. Please try again.");
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    try {
      setPhoto(await shrinkPhoto(file));
    } catch {
      setFormError("Couldn't open that photo. Try another one.");
    }
  };

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setPhoneInput('');
    setPhoto('');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (contact: Contact) => {
    setEditingId(contact.id);
    setForm({
      name: contact.name,
      upiId: contact.upiId,
      type: contact.type,
      category: contact.category,
      notes: contact.notes,
    });
    setPhoneInput(extractPhoneFromNotes(contact.notes));
    setPhoto(photos[personKey(contact.name)] ?? '');
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    const digits = cleanPhoneNumber(phoneInput);
    const notesWithPhone =
      digits.length === 10 && !form.notes.includes(digits)
        ? `Phone: +91 ${digits}${form.notes.trim() ? ` · ${form.notes.trim()}` : ''}`
        : form.notes;
    try {
      const payload = { ...form, notes: notesWithPhone };
      if (editingId) {
        await onUpdateContact(editingId, payload);
      } else {
        await onCreateContact(payload);
      }
      const oldName = contacts.find((c) => c.id === editingId)?.name;
      try {
        onSavePhotos({
          ...(oldName ? { [personKey(oldName)]: '' } : {}),
          ...(photo || oldName ? { [personKey(form.name)]: photo } : {}),
        });
      } catch {
        setImportNotice("This device is out of space, so the photo wasn't saved.");
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      setPhoneInput('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save contact.');
    } finally {
      setSaving(false);
    }
  };

  const quickUpiSuggestions = cleanPhoneNumber(phoneInput).length === 10
    ? ['@ybl', '@okaxis', '@okhdfcbank', '@paytm', '@ibl']
    : [];

  return (
    <div className="space-y-5">
      {/* Phone contacts sync banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold text-slate-900">
            Import phone contacts
          </p>
          <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
            {supportsContactPicker
              ? 'Pick people from your phone. Their photos come too, if your phone has them.'
              : "This browser can't open your contacts. In your phone's Contacts app, export them as a .vcf file and choose it here, or open Paisa in Chrome on Android."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {supportsContactPicker && (
            <button
              type="button"
              onClick={() =>
                runImport(pickPhoneContacts, "Couldn't open your contacts. You can import a .vcf file instead.")
              }
              disabled={importing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ContactIcon className="w-3.5 h-3.5" />
              {importing ? 'Importing...' : 'Choose from phone'}
            </button>
          )}
          <button
            type="button"
            onClick={() => vcfInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            {importing && !supportsContactPicker ? 'Importing...' : 'Import .vcf file'}
          </button>
          <input
            ref={vcfInputRef}
            type="file"
            accept=".vcf,text/vcard,text/x-vcard"
            onChange={handleVcfFile}
            className="hidden"
          />
        </div>
      </div>

      {importNotice && (
        <p className="text-xs font-medium text-blue-800 px-1" role="status">
          {importNotice}
        </p>
      )}

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, UPI ID, or category..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="max-w-full overflow-x-auto no-scrollbar flex items-center p-1 bg-slate-100 rounded-lg">
            {(['all', 'person', 'merchant', 'bill', 'family'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === t
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t === 'all' ? 'All' : CONTACT_TYPE_LABELS[t].split(' ')[0]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openAdd}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Person / Place
          </button>
        </div>
      </div>

      {/* Add/Edit Form Panel */}
      {showForm && (
        <div className="max-sm:!my-0 fixed inset-0 z-50 flex items-end bg-slate-950/45 sm:static sm:z-auto sm:block sm:bg-transparent">
        <form
          onSubmit={handleSubmit}
          className="w-full max-h-[92dvh] sm:max-h-none overflow-y-auto bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingId ? 'Edit saved payee' : 'Add person or place'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Close form"
              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <PersonAvatar name={form.name} photo={photo} />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg"
            >
              {photo ? 'Change photo' : 'Add photo'}
            </button>
            {photo && (
              <button
                type="button"
                onClick={() => setPhoto('')}
                className="px-3 py-2 text-xs font-medium text-slate-600"
              >
                Remove
              </button>
            )}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              aria-label="Photo"
              onChange={handlePhotoFile}
              className="hidden"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Name</label>
              <input
                type="text"
                required
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Rohan Sharma"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mobile number (optional)
              </label>
              <input
                type="tel"
                maxLength={15}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="9876543210"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                UPI ID (optional)
              </label>
              <input
                type="text"
                maxLength={100}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={form.upiId}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                placeholder="rohan@okaxis"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as ContactType })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {(['person', 'merchant', 'bill', 'family'] as const).map((t) => (
                  <option key={t} value={t}>
                    {CONTACT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {quickUpiSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500">Quick UPI ID:</span>
              {quickUpiSuggestions.map((handle) => {
                const candidate = `${cleanPhoneNumber(phoneInput)}${handle}`;
                return (
                  <button
                    key={handle}
                    type="button"
                    onClick={() => setForm({ ...form, upiId: candidate })}
                    className="px-2.5 py-1 font-mono text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                  >
                    {handle}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default category
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                maxLength={400}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional reminder (e.g. rent due on 5th)"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Saving...' : editingId ? 'Update Payee' : 'Save Payee'}
            </button>
          </div>
        </form>
        </div>
      )}

      {/* Contacts list */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              {contacts.length === 0 ? 'No saved people or places yet' : 'No matching contacts'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Import contacts from your phone or add a frequent recipient to track totals.
            </p>
            {contacts.length === 0 && (
              <button
                type="button"
                onClick={openAdd}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Payee
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((contact) => {
              const stat = statsByContact.get(contact.id) ||
                statsByContact.get(`name:${contact.name.toLowerCase()}`) || {
                  sent: 0,
                  received: 0,
                  pendingPay: 0,
                  pendingReceive: 0,
                  count: 0,
                  lastDate: '',
                };
              const savedPhone = extractPhoneFromNotes(contact.notes);

              return (
                <li
                  key={contact.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-3">
                    <PersonAvatar name={contact.name} />
                    <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 break-words">{contact.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {CONTACT_TYPE_LABELS[contact.type]} · {contact.category}
                      {contact.upiId ? ` · ${contact.upiId}` : savedPhone ? ` · +91 ${savedPhone}` : ''}
                    </p>
                    {contact.notes && !contact.notes.startsWith('Phone:') && (
                      <p className="text-xs text-slate-600 mt-1">{contact.notes}</p>
                    )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-start gap-x-6 gap-y-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] text-slate-500">Sent total</p>
                      <p className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                        {formatINR(stat.sent)}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] text-slate-500">Received</p>
                      <p className="font-mono text-sm font-medium text-emerald-700 tabular-nums">
                        {formatINR(stat.received)}
                      </p>
                    </div>
                    <div className="text-left sm:text-right min-w-[84px]">
                      <p className="text-[11px] text-slate-500">Pending</p>
                      <p
                        className={`font-mono text-sm font-medium tabular-nums ${
                          stat.pendingPay > 0
                            ? 'text-amber-700'
                            : stat.pendingReceive > 0
                              ? 'text-blue-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {stat.pendingPay > 0
                          ? `-${formatINR(stat.pendingPay)}`
                          : stat.pendingReceive > 0
                            ? `+${formatINR(stat.pendingReceive)}`
                            : '₹0'}
                      </p>
                    </div>
                    <div className="hidden xl:block text-right min-w-[78px]">
                      <p className="text-[11px] text-slate-500">Last entry</p>
                      <p className="text-xs text-slate-700 tabular-nums">
                        {stat.lastDate ? formatDisplayDate(stat.lastDate) : '—'}
                      </p>
                    </div>

                    <div className="w-full sm:w-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenNew({
                            payeeName: contact.name,
                            payeeUpiId: contact.upiId,
                            category: contact.category,
                            contactId: contact.id,
                          })
                        }
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Entry
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(contact)}
                        aria-label={`Edit ${contact.name}`}
                        className="p-2 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteContact(contact.id)}
                        aria-label={`Delete ${contact.name}`}
                        className="p-2 flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
