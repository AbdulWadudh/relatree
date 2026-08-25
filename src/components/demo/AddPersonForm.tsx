import { useState } from 'react';
import type { Person, Sex } from '@/components/landing/utils/family-data';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** How the new person attaches to somebody already in the tree. */
export type Attachment = 'child-of' | 'parent-of' | 'partner-of';

export interface NewPerson {
  readonly name: string;
  readonly sex: Sex;
  readonly born: number;
  readonly attachment: Attachment;
  readonly relativeId: string;
}

interface AddPersonFormProps {
  readonly people: readonly Person[];
  readonly onAdd: (person: NewPerson) => void;
}

const ATTACHMENTS: readonly { readonly value: Attachment; readonly label: string }[] = [
  { value: 'child-of', label: 'child of' },
  { value: 'parent-of', label: 'parent of' },
  { value: 'partner-of', label: 'partner of' },
];

const SEXES: readonly { readonly value: Sex; readonly label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'unspecified', label: 'Unspecified' },
];

/**
 * Narrowing, not casting. The select yields an unknown value and `as Sex` would assert it away;
 * these check it against the same list the options were rendered from.
 */
function isSex(value: unknown): value is Sex {
  return typeof value === 'string' && SEXES.some((option) => option.value === value);
}

function isAttachment(value: unknown): value is Attachment {
  return typeof value === 'string' && ATTACHMENTS.some((option) => option.value === value);
}

/*
 * Literal ids, not `useId`. HonoX hydrates each island as its own React root, so the server's
 * `useId` counter and the client's disagree and React reports a hydration mismatch it will not
 * patch up — which here would leave every `htmlFor` pointing at an input that no longer has
 * that id, silently unlabelling the form. This renders once per page, so fixed ids are safe.
 */
const FIELD = {
  name: 'demo-name',
  born: 'demo-born',
  sex: 'demo-sex',
  attachment: 'demo-attachment',
  relative: 'demo-relative',
} as const;

const TRIGGER_CLASS = 'min-h-11 w-full';

/**
 * Adds one person and the single edge that ties them in.
 *
 * One edge, not a form full of them, because that is all it takes: every other relationship —
 * siblings, cousins, grandparents, in-laws — is *derived* from the edges already present.
 *
 * Birth year is required rather than optional. Indian kinship distinguishes an elder father's
 * brother from a younger one, so without a year the engine cannot choose between Tau and
 * Chacha, and the demo would be hiding the one thing it exists to show.
 */
export function AddPersonForm({ people, onAdd }: AddPersonFormProps) {
  const [name, setName] = useState('');
  const [born, setBorn] = useState('1995');
  const [sex, setSex] = useState<Sex>('unspecified');
  const [attachment, setAttachment] = useState<Attachment>('child-of');
  /*
   * The selected *person*, not their id. Base UI's combobox uses one generic for both `items`
   * and `value`, so searching by name requires the items to be people — and then the value has
   * to be one too. Object identity holds because adding a person spreads the existing array
   * rather than rebuilding its members.
   */
  const [relative, setRelative] = useState<Person | null>(people[0] ?? null);

  const year = Number.parseInt(born, 10);
  const ready = name.trim().length > 0 && Number.isFinite(year) && relative !== null;
  const relativeName = relative?.name ?? 'someone';
  const attachmentLabel = ATTACHMENTS.find((option) => option.value === attachment)?.label;
  const sexLabel = SEXES.find((option) => option.value === sex)?.label;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || relative === null) return;
        onAdd({ name: name.trim(), sex, born: year, attachment, relativeId: relative.id });
        setName('');
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={FIELD.name}>Name</Label>
          <Input
            id={FIELD.name}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Anjali…"
            autoComplete="off"
            className="min-h-11"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={FIELD.born}>Born</Label>
          <Input
            id={FIELD.born}
            value={born}
            onChange={(event) => setBorn(event.target.value)}
            type="number"
            inputMode="numeric"
            min={1800}
            max={2100}
            className="min-h-11 tabular-nums"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={FIELD.sex}>Sex</Label>
        <Select
          value={sex}
          onValueChange={(value) => {
            if (isSex(value)) setSex(value);
          }}
        >
          <SelectTrigger id={FIELD.sex} className={TRIGGER_CLASS}>
            {/* The label, not the raw value: the trigger otherwise read "unspecified". */}
            <SelectValue>{sexLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent surface="marketing">
            {SEXES.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <fieldset className="space-y-2">
        <legend className="font-medium text-sm">How are they connected?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            value={attachment}
            onValueChange={(value) => {
              if (isAttachment(value)) setAttachment(value);
            }}
          >
            <SelectTrigger
              id={FIELD.attachment}
              aria-label="Relationship"
              className={TRIGGER_CLASS}
            >
              <SelectValue>{attachmentLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent surface="marketing">
              {ATTACHMENTS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/*
            A plain select, not a searchable combobox.
            The combobox would not stay open on a real click and the cause was not pinned down,
            so this is the version that demonstrably works. It needs to become searchable before
            a real family — hundreds of names do not belong in a list — but a picker that opens
            beats a picker that searches and does not.
          */}
          <Select
            value={relative?.id ?? ''}
            onValueChange={(value) => {
              const picked = people.find((person) => person.id === value);
              if (picked !== undefined) setRelative(picked);
            }}
          >
            <SelectTrigger
              id={FIELD.relative}
              aria-label="Existing person"
              className={TRIGGER_CLASS}
            >
              <SelectValue>{relativeName}</SelectValue>
            </SelectTrigger>
            <SelectContent surface="marketing">
              {people.map((person) => (
                <SelectItem key={person.id} value={person.id}>
                  {person.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {/* Reads the selection back as a sentence, so two dropdowns cannot be misread. */}
        <p className="text-muted-foreground text-xs">
          {name.trim() === '' ? 'They' : name.trim()} will be the {attachmentLabel}{' '}
          {relativeName}.
        </p>
      </fieldset>

      <Button type="submit" size="lg" disabled={!ready} className="min-h-11 w-full sm:w-auto">
        Add To Tree
      </Button>
    </form>
  );
}
