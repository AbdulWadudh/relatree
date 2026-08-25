import { sideVariableName } from '@/lib/canvas/kinship-palette';
import type { FamilySide } from '@/lib/relations';

/**
 * A person's picture on their card, or their initials when there isn't one.
 *
 * `Person.photo` is a real `MediaAsset` link in the schema, so a photo is modelled data rather
 * than something to bolt on — but no read path loads it yet, and there are no files behind the
 * sample tree. Initials are therefore the *normal* state of this component, not a placeholder to
 * be replaced later: a genealogy is mostly people nobody has a photograph of, and the card has to
 * look finished either way.
 *
 * The ring carries which side of the family the person sits on. It is a ring rather than a fill
 * so it cannot be confused with the relation badge's colour, and it sits on the avatar rather
 * than the card border so an RTL flip has nothing to mirror.
 */

interface PersonAvatarProps {
  readonly name: string;
  readonly photoUrl?: string;
  readonly side: FamilySide;
  readonly isFocus: boolean;
}

/**
 * First letters of the first and last word. Grapheme-aware via `Intl.Segmenter` where it exists,
 * because `name[0]` splits an emoji or a combining Devanagari cluster in half and renders a
 * broken glyph — and this app's names are not going to be ASCII.
 */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const pick = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]];

  return pick
    .map((word) => {
      if (word === undefined) return '';
      if (typeof Intl.Segmenter === 'function') {
        const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
        const [first] = segmenter.segment(word);
        return first?.segment ?? '';
      }
      return [...word][0] ?? '';
    })
    .join('')
    .toLocaleUpperCase();
}

export function PersonAvatar({ name, photoUrl, side, isFocus }: PersonAvatarProps) {
  const ring = side === 'unplaced' ? 'var(--border)' : `var(${sideVariableName(side)})`;

  return (
    <span
      className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted"
      style={{ boxShadow: `0 0 0 2px ${ring}` }}
      // The name is already on the card beside this; announcing it twice adds nothing.
      aria-hidden={true}
    >
      {photoUrl === undefined ? (
        <span
          className={`font-heading font-semibold text-[13px] leading-none ${
            isFocus ? 'text-foreground' : 'text-muted-foreground'
          }`}
        >
          {initialsOf(name)}
        </span>
      ) : (
        // Dimensions are explicit: a photo arriving late must not resize the card and move
        // every edge that ends on it.
        <img src={photoUrl} alt="" width={36} height={36} className="size-9 object-cover" />
      )}
    </span>
  );
}
