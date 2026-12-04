import { format, isAfter, isThisWeek, isThisYear, isToday, isYesterday, subDays } from 'date-fns';
import type { ChatHistoryItem } from '~/lib/persistence';
import { es, zhCN } from 'date-fns/locale'
import il8n from '~/locales/il8n';

type Bin = { category: string; items: ChatHistoryItem[] };

export function binDates(_list: ChatHistoryItem[]) {
  const bins: Array<Bin> = [];
  if (_list && _list.length > 0) {
    try {
      const list = _list.sort((a, b) => Date.parse(b.createTime as any) - Date.parse(a.createTime as any));

      const binLookup: Record<string, Bin> = {};

      list.forEach((item) => {
        const category = dateCategory(new Date(item.createTime));

        if (!(category in binLookup)) {
          const bin = {
            category,
            items: [item],
          };

          binLookup[category] = bin;

          bins.push(bin);
        } else {
          binLookup[category].items.push(item);
        }
      });

      return bins;
    } catch (error) {
      console.error(error);
    }
  }
  return bins;
}

function dateCategory(date: Date) {
  let locale = { locale: es };
  if (il8n.language === 'zh_CN') {
    locale.locale = zhCN;
  }
  if (isToday(date)) {
    return il8n.t('date.today');
  }

  if (isYesterday(date)) {
    return il8n.t('date.yesterday');
  }

  if (isThisWeek(date)) {
    // e.g., "Monday"
    return format(date, 'eeee', locale);
  }

  const thirtyDaysAgo = subDays(new Date(), 30);

  if (isAfter(date, thirtyDaysAgo)) {
    return il8n.t('date.lastDays30');
  }

  if (isThisYear(date)) {
    // e.g., "July"
    return format(date, 'MMMM', locale);
  }

  // e.g., "July 2023"
  return format(date, 'MMMM yyyy', locale);
}
