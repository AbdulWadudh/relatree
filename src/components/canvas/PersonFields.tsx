import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { CanvasPerson } from './types';

/**
 * Name, years and sex for one person.
 *
 * Split out of `PersonPopover` when that file crossed the line ceiling, and it earns its own file
 * anyway: this is the only part of the editor that is a form, and the rules below are all about
 * forms rather than about canvases.
 *
 * ## Committed on blur, keyed by person
 *
 * Every field is uncontrolled with `defaultValue`, reporting upward on `blur`. A name is typed one
 * character at a time, and pushing each keystroke through the graph re-runs layout, routing and
 * kinship for the whole neighbourhood — once per letter. The `key` on each input is what makes an
 * uncontrolled field safe here: without it, switching to a different person would leave the
 * previous person's text sitting in the box.
 */

interface PersonFieldsProps {
  readonly person: CanvasPerson;
  readonly onChange: (patch: Partial<Omit<CanvasPerson, 'id'>>) => void;
}

/*
 * Literal ids. `useId` is unsafe in an island — HonoX hydrates each as its own React root, so the
 * server's counter and the client's disagree and a mismatched id silently unlinks `htmlFor` from
 * its input. One editor is open at a time, so fixed ids cannot collide.
 */
const FIELD = { name: 'pp-name', born: 'pp-born', died: 'pp-died', sex: 'pp-sex' } as const;

const SEXES = ['female', 'male', 'unspecified'] as const;

const SEX_LABEL: Readonly<Record<(typeof SEXES)[number], string>> = {
  female: 'Female',
  male: 'Male',
  unspecified: 'Not recorded',
};

const LABEL = 'text-[10px] text-muted-foreground';
const CONTROL = 'mt-0.5 h-8 text-xs';

export function PersonFields({ person, onChange }: PersonFieldsProps) {
  return (
    <div className="grid grid-cols-2 gap-x-1.5 gap-y-1">
      <div className="col-span-2">
        <label htmlFor={FIELD.name} className={LABEL}>
          Name
        </label>
        <Input
          key={`${person.id}-name`}
          id={FIELD.name}
          name="person-name"
          defaultValue={person.name}
          autoComplete="off"
          spellCheck={false}
          className={CONTROL}
          onBlur={(event) => {
            const name = event.target.value.trim();
            if (name.length > 0 && name !== person.name) onChange({ name });
          }}
        />
      </div>

      <div>
        <label htmlFor={FIELD.born} className={LABEL}>
          Born
        </label>
        <Input
          key={`${person.id}-born`}
          id={FIELD.born}
          name="person-born"
          type="number"
          inputMode="numeric"
          defaultValue={person.born}
          className={`${CONTROL} tabular-nums`}
          onBlur={(event) => {
            const born = Number.parseInt(event.target.value, 10);
            if (Number.isFinite(born) && born !== person.born) onChange({ born });
          }}
        />
      </div>

      <div>
        <label htmlFor={FIELD.died} className={LABEL}>
          Died
        </label>
        {/* Empty means living. The schema agrees: a missing death date is unrecorded, not alive. */}
        <Input
          key={`${person.id}-died`}
          id={FIELD.died}
          name="person-died"
          type="number"
          inputMode="numeric"
          defaultValue={person.died ?? ''}
          placeholder="Living…"
          className={`${CONTROL} tabular-nums`}
          onBlur={(event) => {
            const raw = event.target.value.trim();
            if (raw.length === 0) {
              if (person.died !== undefined) onChange({ died: undefined });
              return;
            }
            const died = Number.parseInt(raw, 10);
            if (Number.isFinite(died) && died !== person.died) onChange({ died });
          }}
        />
      </div>

      <div className="col-span-2">
        <label htmlFor={FIELD.sex} className={LABEL}>
          Sex
        </label>
        {/*
          The registry `Select`, not a native one. A native `select` renders as the operating
          system's own widget: it ignores the theme, cannot be styled to match anything around it,
          and looked exactly as out of place as it was. This one also carries the focus management,
          keyboard handling and RTL side-logic a hand-rolled replacement silently drops.

          The field is load-bearing rather than demographic decoration: whether a parent's sibling
          is Tau, Bua, Mama or Mausi is decided by the sex of the people along the route, so
          changing it changes what the affected cards say.
        */}
        <Select
          value={person.sex}
          onValueChange={(value) => {
            const next = SEXES.find((sex) => sex === value);
            if (next !== undefined && next !== person.sex) onChange({ sex: next });
          }}
        >
          <SelectTrigger id={FIELD.sex} className={`${CONTROL} w-full`}>
            <SelectValue>{SEX_LABEL[person.sex]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {SEXES.map((sex) => (
              <SelectItem key={sex} value={sex} className="text-xs">
                {SEX_LABEL[sex]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
