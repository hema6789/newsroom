import type { Language } from '@jagruthi/shared';
export const labels = {
  te: { home: 'హోమ్', explore: 'అన్వేషణ', saved: 'బుక్‌మార్క్స్', videos: 'వీడియోలు', account: 'నా ఖాతా', shorts: 'సంక్షిప్త వార్తలు', highlights: 'ఈరోజు ముఖ్యాంశాలు', regional: 'రాయలసీమ', regionNews: 'రాయలసీమ వార్తలు', more: 'మరిన్ని', articles: 'కథనాలు', noVideos: 'ఈ ఎంపికలో ప్రచురించిన వీడియోలు ఇంకా లేవు.', menu: 'మెనూ', close: 'మూసివేయండి', all: 'అన్నీ', search: 'వార్తలను వెతకండి', recent: 'ఇటీవలి శోధనలు', browse: 'వర్గాలు', local: 'స్థానిక వార్తలు', play: 'వీడియో చూడండి', today: 'తాజా వార్తలు' },
  en: { home: 'Home', explore: 'Explore', saved: 'Bookmarks', videos: 'Videos', account: 'My account', shorts: 'Short news', highlights: 'Today’s headlines', regional: 'Rayalaseema', regionNews: 'Across Rayalaseema', more: 'More', articles: 'Articles', noVideos: 'No published videos for this selection yet.', menu: 'Menu', close: 'Close', all: 'All', search: 'Search news', recent: 'Recent searches', browse: 'Categories', local: 'Local news', play: 'Play video', today: 'Latest news' },
  hi: { home: 'होम', explore: 'खोजें', saved: 'बुकमार्क', videos: 'वीडियो', account: 'मेरा खाता', shorts: 'संक्षिप्त समाचार', highlights: 'आज की सुर्खियाँ', regional: 'रायलसीमा', regionNews: 'रायलसीमा की खबरें', more: 'अन्य', articles: 'लेख', noVideos: 'इस चयन में अभी कोई प्रकाशित वीडियो नहीं है।', menu: 'मेन्यू', close: 'बंद करें', all: 'सभी', search: 'समाचार खोजें', recent: 'हाल की खोजें', browse: 'श्रेणियाँ', local: 'स्थानीय खबरें', play: 'वीडियो देखें', today: 'ताज़ा समाचार' },
} satisfies Record<Language, Record<string, string>>;
export const tabs = ['home', 'explore', 'saved', 'videos', 'account'] as const;
export const tabIcons = { home: 'home', explore: 'compass', saved: 'bookmark', videos: 'play-circle', account: 'user' };
export const categoryIcons: Record<string, [string, string]> = {
  home: ['home', '#a60808'], breaking: ['zap', '#bd4400'], local: ['map-pin', '#127641'],
  politics: ['columns', '#874b25'], cinema: ['film', '#725295'], sports: ['award', '#285c9c'],
  'andhra-pradesh': ['map', '#cc7300'], telangana: ['map', '#a22957'], national: ['flag', '#6553a2'],
  international: ['globe', '#346eaf'], business: ['briefcase', '#8b5542'], technology: ['cpu', '#38768a'],
  education: ['book-open', '#aa6810'], jobs: ['archive', '#883c87'], agriculture: ['sun', '#4e7b24'],
  health: ['heart', '#b23948'], devotional: ['sunrise', '#8f5b0b'], lifestyle: ['coffee', '#777044'],
  tourism: ['camera', '#1f7a8c'],
};
