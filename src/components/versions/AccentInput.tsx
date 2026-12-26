import { useState, type ComponentProps } from 'react';

interface Props extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
  color: string;
  onColor: (color: string) => void;
  includeHash?: boolean;
}

// An incomplete edit must never overwrite a working CSS color or saved preference.
export default function AccentInput({ color, onColor, includeHash, ...props }: Props) {
  const [draft, setDraft] = useState<string>();
  return (
    <input
      {...props}
      type="text"
      maxLength={includeHash ? 7 : 6}
      value={draft ?? (includeHash ? color.toUpperCase() : color.slice(1))}
      onBlur={() => setDraft(undefined)}
      onChange={event => {
        const value = event.currentTarget.value;
        const hex = value.startsWith('#') ? value : '#' + value;
        if (/^#[0-9a-f]{6}$/i.test(hex)) {
          setDraft(undefined);
          onColor(hex);
        } else if (!value || /^#[0-9a-f]{0,5}$/i.test(hex)) {
          setDraft(value);
        }
      }}
    />
  );
}
