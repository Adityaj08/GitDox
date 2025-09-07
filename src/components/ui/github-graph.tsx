import { useEffect, useState } from "react";

interface ContributionDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

interface GitHubGraphProps {
  username: string;
  githubToken: string;
}

export function GitHubGraph({ username, githubToken }: GitHubGraphProps) {
  const [contributions, setContributions] = useState<ContributionDay[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchContributions = async () => {
      try {
        // Get the start of the current year
        const currentYear = new Date().getFullYear();
        const startDate = new Date(currentYear, 0, 1).toISOString();

        const query = `
          query($username: String!, $from: DateTime!) {
            user(login: $username) {
              contributionsCollection(from: $from) {
                contributionCalendar {
                  totalContributions
                  weeks {
                    contributionDays {
                      contributionCount
                      date
                      weekday
                    }
                  }
                }
              }
            }
          }
        `;

        const response = await fetch('https://api.github.com/graphql', {
          method: 'POST',
          headers: {
            'Authorization': `bearer ${githubToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query,
            variables: {
              username,
              from: startDate
            }
          }),
        });

        const data = await response.json();
        const calendar = data.data.user.contributionsCollection.contributionCalendar;
        
        // Process the data into our format
        const days: ContributionDay[] = [];
        calendar.weeks.forEach((week: any) => {
          week.contributionDays.forEach((day: any) => {
            let level: 0 | 1 | 2 | 3 | 4 = 0;
            const count = day.contributionCount;
            
            // Determine level based on contribution count
            if (count > 0) level = 1;
            if (count >= 5) level = 2;
            if (count >= 10) level = 3;
            if (count >= 15) level = 4;

            days.push({
              date: day.date,
              count: day.contributionCount,
              level
            });
          });
        });

        setContributions(days);
      } catch (error) {
        console.error('Error fetching GitHub contributions:', error);
      } finally {
        setLoading(false);
      }
    };

    if (username && githubToken) {
      fetchContributions();
    }
  }, [username, githubToken]);

  if (loading) {
    return (
      <div className="animate-pulse">
        <div className="h-[120px] bg-muted rounded-md"></div>
      </div>
    );
  }

  // Group contributions by weeks
  const weeks: ContributionDay[][] = [];
  let currentWeek: ContributionDay[] = [];
  
  contributions.forEach((day, index) => {
    currentWeek.push(day);
    if (currentWeek.length === 7 || index === contributions.length - 1) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  });

  return (
    <div className="w-full overflow-hidden">
      <div className="flex gap-[2px]">
        {weeks.map((week, weekIndex) => (
          <div key={weekIndex} className="flex flex-col gap-[2px]">
            {week.map((day, dayIndex) => (
              <div
                key={`${weekIndex}-${dayIndex}`}
                className={`
                  w-[10px] h-[10px] rounded-sm
                  ${day.level === 0 && 'bg-muted hover:bg-muted/80'}
                  ${day.level === 1 && 'bg-primary/20 hover:bg-primary/30'}
                  ${day.level === 2 && 'bg-primary/40 hover:bg-primary/50'}
                  ${day.level === 3 && 'bg-primary/60 hover:bg-primary/70'}
                  ${day.level === 4 && 'bg-primary/80 hover:bg-primary/90'}
                `}
                title={`${day.count} contributions on ${new Date(day.date).toLocaleDateString()}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
} 