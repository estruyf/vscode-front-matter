import { Messenger } from '@estruyf/vscode/dist/client';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import * as React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRecoilValue } from 'recoil';
import * as l10n from '@vscode/l10n';
import { GeneralCommands } from '../../../constants';
import { LocalizationKey } from '../../../localization';
import { DashboardMessage } from '../../DashboardMessage';
import { Page } from '../../models';
import { SettingsSelector } from '../../state';
import { openFile } from '../../utils/MessageHandlers';
import { NavigationBar, NavigationItem } from '../Layout';
import { PageLayout } from '../Layout/PageLayout';
import { cn } from '../../../utils/cn';
import { CountEntry, getOverview, getYear, InsightsPost } from './insightsData';

export interface IInsightsViewProps {
  pages: Page[];
}

const monthName = (month: number, style: 'short' | 'long' = 'short') =>
  new Date(2000, month, 1).toLocaleString(undefined, { month: style });

const formatDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

const Tile: React.FunctionComponent<{ label: string; value: React.ReactNode; sub?: React.ReactNode }> = ({
  label,
  value,
  sub
}) => (
  <div className="p-4 min-w-0 border border-[var(--frontmatter-border)] rounded bg-[var(--vscode-editor-background)]">
    <div className="text-xs text-[var(--frontmatter-secondary-text)]">{label}</div>
    <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    {sub && <div className="mt-1 text-xs text-[var(--frontmatter-secondary-text)] truncate">{sub}</div>}
  </div>
);

const Panel: React.FunctionComponent<{ title: string; hint?: string; className?: string }> = ({
  title,
  hint,
  className,
  children
}: React.PropsWithChildren<{ title: string; hint?: string; className?: string }>) => (
  <section
    className={cn(
      'p-4 min-w-0 border border-[var(--frontmatter-border)] rounded bg-[var(--vscode-editor-background)]',
      className
    )}
  >
    <h2 className="text-base font-semibold">{title}</h2>
    {hint && <p className="mt-1 text-xs text-[var(--frontmatter-secondary-text)]">{hint}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

interface Bar {
  label: string;
  value: number;
  selected?: boolean;
  onClick?: () => void;
}

/**
 * One series, so the panel title names it. Each bar carries its count on top, so no axis is needed.
 */
const BarChart: React.FunctionComponent<{ bars: Bar[] }> = ({ bars }) => {
  const max = Math.max(1, ...bars.map((bar) => bar.value));
  const labelEvery = bars.length > 16 ? 2 : 1;

  return (
    <div>
      <div className="flex items-end gap-1 h-40">
        {bars.map((bar, index) => {
          const Element = bar.onClick ? 'button' : 'div';
          return (
            <Element
              key={`${bar.label}-${index}`}
              type={bar.onClick ? 'button' : undefined}
              onClick={bar.onClick}
              title={l10n.t(LocalizationKey.dashboardInsightsViewChartBar, bar.label, bar.value)}
              aria-label={l10n.t(LocalizationKey.dashboardInsightsViewChartBar, bar.label, bar.value)}
              className={cn(
                'group flex-1 min-w-0 h-full flex flex-col justify-end items-center',
                bar.onClick && 'cursor-pointer'
              )}
            >
              <span className="text-[10px] tabular-nums text-[var(--frontmatter-secondary-text)] mb-1">
                {bar.value || ''}
              </span>
              <span
                className={cn(
                  'w-full max-w-[48px] rounded-t-sm transition-opacity',
                  bar.selected ? 'opacity-100' : 'opacity-70',
                  bar.onClick && 'group-hover:opacity-100'
                )}
                style={{
                  height: `${(bar.value / max) * 100}%`,
                  minHeight: bar.value ? 2 : 0,
                  background: 'var(--fm-accent)'
                }}
              />
            </Element>
          );
        })}
      </div>
      <div className="flex gap-1 mt-1 border-t border-[var(--frontmatter-border)] pt-1">
        {bars.map((bar, index) => (
          <span
            key={`${bar.label}-${index}`}
            className={cn(
              'flex-1 min-w-0 text-center text-[10px] tabular-nums truncate',
              bar.selected ? 'text-[var(--vscode-foreground)] font-semibold' : 'text-[var(--frontmatter-secondary-text)]'
            )}
          >
            {index % labelEvery === 0 || bar.selected ? bar.label : ''}
          </span>
        ))}
      </div>
    </div>
  );
};

const RankList: React.FunctionComponent<{ entries: CountEntry[] }> = ({ entries }) => {
  if (!entries.length) {
    return <p className="text-sm text-[var(--frontmatter-secondary-text)]">{l10n.t(LocalizationKey.dashboardInsightsViewNoneYet)}</p>;
  }

  const max = Math.max(1, ...entries.map((entry) => entry.count));
  return (
    <ul className="space-y-1.5">
      {entries.map((entry) => (
        <li key={entry.key} className="grid grid-cols-[minmax(0,10rem)_1fr_2.5rem] items-center gap-2 text-sm">
          <span className="truncate" title={entry.key}>{entry.key}</span>
          <span className="h-2 rounded-sm bg-[var(--fm-accent-soft)] overflow-hidden">
            <span className="block h-full rounded-sm bg-[var(--fm-accent)]" style={{ width: `${(entry.count / max) * 100}%` }} />
          </span>
          <span className="text-right tabular-nums text-[var(--frontmatter-secondary-text)]">{entry.count}</span>
        </li>
      ))}
    </ul>
  );
};

const PostList: React.FunctionComponent<{ posts: InsightsPost[] }> = ({ posts }) => {
  const byMonth = useMemo(() => {
    const groups = new Map<number, InsightsPost[]>();
    for (const post of posts) {
      const month = new Date(post.published).getMonth();
      groups.set(month, [...(groups.get(month) || []), post]);
    }
    return [...groups.entries()].sort((a, b) => b[0] - a[0]);
  }, [posts]);

  return (
    <div className="space-y-4">
      {byMonth.map(([month, monthPosts]) => (
        <div key={month}>
          <h3 className="text-xs uppercase tracking-wide text-[var(--frontmatter-secondary-text)] mb-1">
            {monthName(month, 'long')} <span className="tabular-nums">· {monthPosts.length}</span>
          </h3>
          <ul className="divide-y divide-[var(--frontmatter-border)]">
            {monthPosts.map((post) => (
              <li key={post.filePath}>
                <button
                  type="button"
                  onClick={() => openFile(post.filePath)}
                  title={l10n.t(LocalizationKey.commonOpenWithValue, post.title)}
                  className="w-full grid grid-cols-[4.5rem_1fr] gap-3 py-1.5 text-left text-sm hover:bg-[var(--frontmatter-list-hover-background)] hover:text-[var(--frontmatter-list-selected-text)]"
                >
                  <span className="tabular-nums text-[var(--frontmatter-secondary-text)]">{formatDate(post.published)}</span>
                  <span className="min-w-0">
                    <span className="block truncate">{post.title}</span>
                    {post.tags.length > 0 && (
                      <span className="block truncate text-xs text-[var(--frontmatter-secondary-text)]">
                        {post.tags.join(', ')}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

export const InsightsView: React.FunctionComponent<IInsightsViewProps> = ({
  pages
}: React.PropsWithChildren<IInsightsViewProps>) => {
  const settings = useRecoilValue(SettingsSelector);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  const overview = useMemo(() => getOverview(pages || [], settings?.draftField), [pages, settings?.draftField]);
  const yearData = useMemo(
    () => (selectedYear !== null ? getYear(pages || [], settings?.draftField, selectedYear) : null),
    [pages, settings?.draftField, selectedYear]
  );

  const years = overview.years.map((entry) => entry.year);
  const firstYear = years[0];
  const lastYear = years[years.length - 1];

  const stepYear = useCallback(
    (step: number) => {
      if (selectedYear === null || !years.length) {
        return;
      }
      const next = selectedYear + step;
      if (next >= firstYear && next <= lastYear) {
        setSelectedYear(next);
      }
    },
    [selectedYear, firstYear, lastYear, years.length]
  );

  // Left and right arrow keys walk through the years
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        stepYear(-1);
      } else if (event.key === 'ArrowRight') {
        stepYear(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepYear]);

  useEffect(() => {
    Messenger.send(DashboardMessage.setTitle, l10n.t(LocalizationKey.dashboardHeaderTabsInsights));

    Messenger.send(GeneralCommands.toVSCode.logging.info, {
      message: 'Insights view loaded',
      location: 'DASHBOARD'
    });
  }, []);

  const renderOverview = () => (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
        <Tile
          label={l10n.t(LocalizationKey.dashboardInsightsViewTilePublished)}
          value={overview.published}
          sub={overview.firstYear ? l10n.t(LocalizationKey.dashboardInsightsViewTilePublishedSince, overview.firstYear) : undefined}
        />
        <Tile label={l10n.t(LocalizationKey.dashboardInsightsViewTilePerYear)} value={overview.averagePerYear} />
        <Tile
          label={l10n.t(LocalizationKey.dashboardInsightsViewTileSinceLast)}
          value={overview.daysSinceLast === null ? '–' : l10n.t(LocalizationKey.dashboardInsightsViewDays, overview.daysSinceLast)}
          sub={overview.lastPost?.title}
        />
        <Tile
          label={l10n.t(LocalizationKey.dashboardInsightsViewTileDrafts)}
          value={overview.drafts}
          sub={overview.scheduled ? l10n.t(LocalizationKey.dashboardInsightsViewTileScheduled, overview.scheduled) : undefined}
        />
      </div>

      <Panel
        title={l10n.t(LocalizationKey.dashboardInsightsViewChartPerYear)}
        hint={l10n.t(LocalizationKey.dashboardInsightsViewChartPerYearHint)}
      >
        <BarChart
          bars={overview.years.map((entry) => ({
            label: `${entry.year}`,
            value: entry.count,
            onClick: () => setSelectedYear(entry.year)
          }))}
        />
      </Panel>

      <Panel title={l10n.t(LocalizationKey.dashboardInsightsViewTagsAllTime)}>
        <RankList entries={overview.tags} />
      </Panel>
    </div>
  );

  const renderYear = () => {
    if (!yearData) {
      return null;
    }

    const delta = yearData.previousCount === null ? null : yearData.count - yearData.previousCount;

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="p-1 rounded hover:bg-[var(--frontmatter-list-hover-background)] disabled:opacity-30 disabled:cursor-default"
            title={l10n.t(LocalizationKey.dashboardInsightsViewYearPrevious)}
            aria-label={l10n.t(LocalizationKey.dashboardInsightsViewYearPrevious)}
            disabled={yearData.year <= firstYear}
            onClick={() => stepYear(-1)}
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          <h2 className="text-2xl font-semibold tabular-nums">{yearData.year}</h2>
          <button
            type="button"
            className="p-1 rounded hover:bg-[var(--frontmatter-list-hover-background)] disabled:opacity-30 disabled:cursor-default"
            title={l10n.t(LocalizationKey.dashboardInsightsViewYearNext)}
            aria-label={l10n.t(LocalizationKey.dashboardInsightsViewYearNext)}
            disabled={yearData.year >= lastYear}
            onClick={() => stepYear(1)}
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
          <Tile
            label={l10n.t(LocalizationKey.dashboardInsightsViewYearPosts, yearData.year)}
            value={yearData.count}
            sub={
              delta === null
                ? l10n.t(LocalizationKey.dashboardInsightsViewYearFirstYear)
                : l10n.t(LocalizationKey.dashboardInsightsViewYearComparedTo, `${delta > 0 ? '+' : ''}${delta}`, yearData.year - 1)
            }
          />
          <Tile
            label={l10n.t(LocalizationKey.dashboardInsightsViewYearBusiestMonth)}
            value={yearData.busiestMonth === null ? '–' : monthName(yearData.busiestMonth, 'long')}
            sub={yearData.busiestMonth === null ? undefined : l10n.t(LocalizationKey.dashboardInsightsViewPosts, yearData.months[yearData.busiestMonth])}
          />
          <Tile label={l10n.t(LocalizationKey.dashboardInsightsViewYearActiveMonths)} value={`${yearData.activeMonths} / 12`} />
        </div>

        <Panel title={l10n.t(LocalizationKey.dashboardInsightsViewChartPerMonth, yearData.year)}>
          <BarChart bars={yearData.months.map((count, month) => ({ label: monthName(month), value: count }))} />
        </Panel>

        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          <Panel title={l10n.t(LocalizationKey.dashboardInsightsViewTagsYear, yearData.year)}>
            <RankList entries={yearData.tags} />
          </Panel>
          <Panel title={l10n.t(LocalizationKey.dashboardInsightsViewCategoriesYear, yearData.year)}>
            <RankList entries={yearData.categories} />
          </Panel>
        </div>

        <Panel title={l10n.t(LocalizationKey.dashboardInsightsViewYearPosts, yearData.year)}>
          {yearData.posts.length ? (
            <PostList posts={yearData.posts} />
          ) : (
            <p className="text-sm text-[var(--frontmatter-secondary-text)]">
              {l10n.t(LocalizationKey.dashboardInsightsViewYearNoPosts, yearData.year)}
            </p>
          )}
        </Panel>
      </div>
    );
  };

  return (
    <PageLayout contentClass={`relative w-full flex-grow flex flex-col mx-auto overflow-hidden`}>
      <div className={`h-full w-full flex`}>
        <NavigationBar title={l10n.t(LocalizationKey.dashboardInsightsViewNavigationBarTitle)}>
          <NavigationItem isSelected={selectedYear === null} onClick={() => setSelectedYear(null)}>
            <span className="flex-1">{l10n.t(LocalizationKey.dashboardInsightsViewNavigationItemAllYears)}</span>
            <span className="tabular-nums opacity-70">{overview.published}</span>
          </NavigationItem>
          {[...overview.years].reverse().map((entry) => (
            <NavigationItem
              key={entry.year}
              isSelected={selectedYear === entry.year}
              onClick={() => setSelectedYear(entry.year)}
            >
              <span className="flex-1 tabular-nums">{entry.year}</span>
              <span className="tabular-nums opacity-70">{entry.count}</span>
            </NavigationItem>
          ))}
        </NavigationBar>

        <div className="w-10/12 h-full overflow-auto px-6 py-6">
          {overview.published === 0 ? (
            <p className="text-sm text-[var(--frontmatter-secondary-text)]">{l10n.t(LocalizationKey.dashboardInsightsViewEmpty)}</p>
          ) : selectedYear === null ? (
            renderOverview()
          ) : (
            renderYear()
          )}

          {overview.undated > 0 && (
            <p className="mt-4 text-xs text-[var(--frontmatter-secondary-text)]">
              {l10n.t(LocalizationKey.dashboardInsightsViewUndated, overview.undated)}
            </p>
          )}
        </div>
      </div>
    </PageLayout>
  );
};
