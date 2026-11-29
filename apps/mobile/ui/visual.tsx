import Feather from '@expo/vector-icons/Feather';
import { Image } from 'react-native';
import type { ComponentProps } from 'react';
import { useReaderAppearance } from '../reader/appearance';
import mark from '../assets/region-mark.png';

export function BrandMark({ size = 36 }: { size?: number }) {
  return <Image source={mark} accessible={false} resizeMode="contain" style={{ width: size * 0.65, height: size }} />;
}

export function Icon({ name, size = 22, color = '#20242b' }: { name: string; size?: number; color?: string }) {
  return <Feather accessible={false} name={name as ComponentProps<typeof Feather>['name']} size={size} color={color} />;
}

export function usePalette() {
  const { dark } = useReaderAppearance();
  return dark
    ? { dark, bg: '#191818', surface: '#252323', text: '#fffafa', muted: '#cbbfbb', line: '#494241', red: '#ff9085', tint: '#402928' }
    : { dark, bg: '#fff', surface: '#faf8f6', text: '#20242b', muted: '#665e5b', line: '#e8e4e1', red: '#a60808', tint: '#fff2ee' };
}
