import { describe, expect, it } from 'vitest';
import { SHORTCUTS, platformOf, shortcutLabel } from '../src/shortcuts';

describe('the platform of the keyboard', () => {
  it('is a Mac for macOS, and for an iPad or iPhone', () => {
    expect(platformOf({ userAgentData: { platform: 'macOS' } })).toBe('mac');
    expect(platformOf({ platform: 'MacIntel' })).toBe('mac');
    expect(platformOf({ platform: 'iPad' })).toBe('mac');
    expect(platformOf({ platform: 'iPhone' })).toBe('mac');
  });
  it('is the other kind for Windows, Linux, Chrome OS and Android, and when nothing is said', () => {
    for (const platform of ['Win32', 'Linux x86_64', 'Linux armv8l', 'CrOS']) expect(platformOf({ platform })).toBe('other');
    expect(platformOf({ userAgentData: { platform: 'Windows' }, platform: 'MacIntel' })).toBe('other'); // (the newer field wins)
    expect(platformOf({})).toBe('other');
  });
});

describe('the shortcut labels', () => {
  it('use Cmd on a Mac and Ctrl elsewhere', () => {
    expect(shortcutLabel('copy', 'mac')).toBe('⌘C');
    expect(shortcutLabel('copy', 'other')).toBe('Ctrl+C');
    expect(shortcutLabel('paste', 'mac')).toBe('⌘V');
    expect(shortcutLabel('paste', 'other')).toBe('Ctrl+V');
  });
  it('differ for Redo, as the platforms do', () => {
    expect(shortcutLabel('redo', 'mac')).toBe('⇧⌘Z');
    expect(shortcutLabel('redo', 'other')).toBe('Ctrl+Y');
  });
  it('are the same where the key is the same', () => {
    expect(shortcutLabel('indent', 'mac')).toBe(shortcutLabel('indent', 'other'));
  });
  it('are empty for a shortcut that does not exist', () => {
    expect(shortcutLabel('nothing', 'mac')).toBe('');
  });
  it('have a unique id each, and a label for both platforms', () => {
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length);
    for (const s of SHORTCUTS) { expect(s.name).toBeTruthy(); expect(s.mac).toBeTruthy(); expect(s.other).toBeTruthy(); }
  });
});
