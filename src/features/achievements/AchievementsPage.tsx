import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/appDb';
import { deriveAchievements, type Achievement, type AchievementGroup } from '../../domain/achievements';
import { collectLoggedSets, formatKg } from '../../domain/strengthStats';

const groupTitles: Record<AchievementGroup, string> = {
  workouts: 'Treeningud',
  weekStreak: 'Nädalad järjest',
  volume: 'Kogumaht',
};

function formatTonnes(kg: number) {
  return kg >= 1000 ? `${String(Math.round(kg / 100) / 10).replace('.', ',')} t` : formatKg(Math.round(kg));
}

function formatProgress(achievement: Achievement) {
  if (achievement.group === 'volume') return `${formatTonnes(achievement.value)} / ${formatTonnes(achievement.threshold)}`;
  return `${achievement.value} / ${achievement.threshold}`;
}

export function AchievementsPage() {
  const data = useLiveQuery(async () => {
    const [sessions, sessionExercises, setResults, dayExercises] = await Promise.all([
      db.sessions.toArray(),
      db.sessionExercises.toArray(),
      db.setResults.toArray(),
      db.dayExercises.toArray(),
    ]);
    return deriveAchievements(sessions, collectLoggedSets({ sessions, sessionExercises, setResults, dayExercises }));
  }, []);

  if (data === undefined) return null;

  const { stats, achievements } = data;
  const unlockedCount = achievements.filter((item) => item.achieved).length;
  const groups = (Object.keys(groupTitles) as AchievementGroup[]).map((group) => ({
    group,
    items: achievements.filter((item) => item.group === group),
  }));

  return (
    <section className="page stack">
      <div className="section-header">
        <div>
          <p className="eyebrow">Järjepidevus</p>
          <h2>Saavutused</h2>
        </div>
      </div>

      <section className="panel achievement-stats" aria-label="Kokkuvõte">
        <div>
          <strong>{stats.workoutCount}</strong>
          <span>treeningut</span>
        </div>
        <div>
          <strong>{stats.currentWeekStreak}</strong>
          <span>nädalat järjest praegu</span>
        </div>
        <div>
          <strong>{stats.longestWeekStreak}</strong>
          <span>pikim nädalate seeria</span>
        </div>
        <div>
          <strong>{formatTonnes(stats.totalVolume)}</strong>
          <span>tõstetud kokku</span>
        </div>
      </section>
      <p className="muted">{`Avatud ${unlockedCount} / ${achievements.length} märki.`}</p>

      {groups.map(({ group, items }) => (
        <section key={group} className="panel stat-panel" aria-label={groupTitles[group]}>
          <h3>{groupTitles[group]}</h3>
          <ul className="achievement-list">
            {items.map((item) => (
              <li
                key={item.id}
                className={item.achieved ? 'achievement achieved' : 'achievement locked'}
                data-testid={`achievement-${item.id}`}
              >
                <span className="achievement-emoji" aria-hidden="true">{item.emoji}</span>
                <div className="achievement-text">
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                  {item.achieved && item.achievedAt ? (
                    <span className="achievement-date">{`Saavutatud ${new Date(item.achievedAt).toLocaleDateString('et-EE')}`}</span>
                  ) : (
                    <>
                      <span className="volume-row-bar" aria-hidden="true">
                        <span style={{ width: `${Math.min(100, (item.value / item.threshold) * 100)}%` }} />
                      </span>
                      <span className="achievement-progress">{formatProgress(item)}</span>
                    </>
                  )}
                </div>
                <span className="visually-hidden">{item.achieved ? 'Saavutatud' : 'Lukus'}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="stat-footnote">
        Arvesse lähevad lõpetatud ja poolikuna lõpetatud treeningud, katkestatud treeningud ei lähe. Nädal algab esmaspäeval ja
        jooksva nädala seeria ei katke enne, kui nädal on läbi. Maht on kordused × raskus nagu mahuanalüüsis. Midagi ei salvestata
        eraldi: kõik arvutatakse ajaloost.
      </p>
    </section>
  );
}
