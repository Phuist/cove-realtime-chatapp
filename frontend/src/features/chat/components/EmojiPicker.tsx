import React, { useEffect, useEffectEvent, useRef } from 'react';
import { Picker } from 'emoji-mart';
import data from '@emoji-mart/data';
import vietnamese from '@emoji-mart/data/i18n/vi.json';

interface EmojiPickerProps {
  onSelectEmoji: (emoji: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const EmojiPicker: React.FC<EmojiPickerProps> = ({ onSelectEmoji, isOpen, onClose }) => {
  const pickerRef = useRef<HTMLDivElement>(null);
  const selectEmoji = useEffectEvent(({ native }: { native?: string }) => {
    if (native) onSelectEmoji(native);
  });

  useEffect(() => {
    const parent = pickerRef.current;
    if (!isOpen || !parent) return;

    new Picker({
      parent,
      data,
      onEmojiSelect: selectEmoji,
      theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      locale: 'vi',
      i18n: vietnamese,
      previewPosition: 'none',
      skinTonePosition: 'none',
      searchPosition: 'top',
      navPosition: 'top',
      perLine: 8,
      maxFrequentRows: 1,
    });
    return () => parent.replaceChildren();
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (pickerRef.current && !pickerRef.current.contains(target) && !target.closest('.emoji-toggle-btn')) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={pickerRef}
      className="absolute bottom-16 right-12 z-50 shadow-2xl rounded-2xl overflow-hidden border border-border bg-card animate-in fade-in slide-in-from-bottom-2 duration-150"
    />
  );
};
