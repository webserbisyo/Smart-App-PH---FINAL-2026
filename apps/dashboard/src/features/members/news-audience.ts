import { newsWords, pointsWords, type NewsAudience } from '@smartapp/core';
import { useStampCard } from '@smartapp/data';

type ByAudience = Readonly<Record<NewsAudience, string>>;

const STAMPS: { name: ByAudience; help: ByAudience } = {
  name: newsWords.audience,
  help: newsWords.audienceHelp,
};
const POINTS: typeof STAMPS = {
  name: { ...newsWords.audience, ...pointsWords.news.audience },
  help: { ...newsWords.audienceHelp, ...pointsWords.news.audienceHelp },
};

/** What each group of News is called in this shop: by stamps, or by points (T240). */
export function useNewsAudience(): typeof STAMPS {
  return useStampCard().data?.points ? POINTS : STAMPS;
}
