import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import type { ViewStyle, StyleProp } from 'react-native';
import { feedItemSchema, publicCorrectionSchema } from '@jagruthi/shared';
import { Icon, usePalette } from '../ui/visual';
import fort from '../assets/rayalaseema-fort.png';

export function publicApi() {
  const origin = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
  const apikey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!origin || !apikey) throw new Error('Missing reader configuration');
  return { origin, apikey };
}

export function ArticleCover({ path, style }: { path?: string | null; style: StyleProp<ViewStyle> }) {
  const [failed, setFailed] = useState('');
  const cover = useQuery({
    queryKey: ['cover-url', path],
    enabled: Boolean(path && /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path)),
    staleTime: 50 * 60 * 1000,
    retry: false,
    queryFn: async ({ signal }) => {
      const { origin, apikey } = publicApi();
      const response = await fetch(origin + '/storage/v1/object/sign/news-covers/' + path, {
        method: 'POST', headers: { apikey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresIn: 3600 }), signal,
      });
      if (!response.ok) return null;
      const { signedURL } = await response.json();
      return typeof signedURL === 'string' && signedURL.startsWith('/object/sign/')
        ? origin + '/storage/v1' + signedURL : null;
    },
  });
  const uri = cover.data;
  return <View style={[style, styles.crop]}>
    <Image accessible={false} source={uri && uri !== failed ? { uri } : fort}
      onError={uri ? () => setFailed(uri) : undefined} resizeMode="cover" style={styles.image} />
  </View>;
}

export function usePublishedStory(id?: string) {
  return useQuery({
    queryKey: ['article-detail', id],
    queryFn: async ({ signal }) => {
      const valid = feedItemSchema.shape.id.parse(id);
      const { origin, apikey } = publicApi();
      const fields = 'id,article_id,language,title,summary,source_url,is_demo,published_at,district,category,cover_path,has_body,body';
      const [response, corrections] = await Promise.all([
        fetch(origin + '/rest/v1/published_news?select=' + fields + '&id=eq.' + valid, { headers: { apikey }, signal }),
        fetch(origin + '/rest/v1/rpc/public_article_corrections?p_id=' + valid, { headers: { apikey }, signal }),
      ]);
      if (!response.ok || !corrections.ok) throw new Error('Article request failed');
      const [story] = feedItemSchema.extend({ body: feedItemSchema.shape.summary.nullable() }).array().parse(await response.json());
      return story ? { ...story, corrections: publicCorrectionSchema.array().parse(await corrections.json()) } : null;
    },
  });
}

export function IconButton({ name, label, onPress, selected, disabled }: {
  name: string; label: string; onPress: () => void; selected?: boolean; disabled?: boolean;
}) {
  const palette = usePalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }}
    onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.iconButton, { opacity: disabled || pressed ? 0.5 : 1 }]}>
    <Icon name={name} size={20} color={selected ? palette.red : palette.text} />
  </Pressable>;
}

const styles = StyleSheet.create({
  crop: { overflow: 'hidden' },
  image: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
