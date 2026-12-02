import { useEffect, useState } from 'react';
import type { SessionSummary } from '../bridge';
import { Menu, type MenuItem } from '../Menu';
import { agentWord, elapsed, isRunning, sessionName, statusOf } from '../tasks/present';

interface Props {
  /** The agent as the task records it. */
  agent: { id: string; cwd: string; name: string | null };
  /** What the host says about it now; undefined when the host no longer has it. */
  live: SessionSummary | undefined;
  onOpen: () => void;
  menu?: MenuItem[];
}

// The elapsed time ticks while a row is working or waiting, as Perch's does.
function useNow(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [ticking]);
  return now;
}

/**
 * One agent on a line, after Perch's session row: a status dot, the name, and the status word on the right. While
 * it works or waits a second line says on what and for how long. One that isn't running is faded; the whole row
 * opens it. The folder and id are in the tooltip, not on the line.
 */
export function AgentRow({ agent, live, onOpen, menu }: Props) {
  const status = live ? statusOf(live) : 'ended';
  const running = isRunning(status);
  const now = useNow(status === 'busy' || status === 'waiting');
  const name = sessionName({ ...agent, name: live?.name ?? agent.name });
  const doing = status === 'busy' ? (live?.activity ?? 'working') : status === 'waiting' ? (live?.activity ?? 'waiting on you') : null;
  const subagents = status === 'busy' && live && live.subagents.length > 0 ? `${live.subagents.length} subagent${live.subagents.length === 1 ? '' : 's'}` : null;

  return (
    <li className={`agent-row${running ? '' : ' faded'}`}>
      <button className="agent-row-main" disabled={status === 'ended'} title={`${agent.cwd}\n${agent.id}`} onClick={onOpen}>
        <span className={`status status-${status}`}>
          <span className="dot" />
        </span>
        <span className="agent-row-text">
          <span className="agent-row-name">
            <span className="who">{name}</span>
            {live?.observed && running && <span className="tag-outside">outside Ochre</span>}
          </span>
          {doing && (
            <span className={`agent-row-doing${status === 'waiting' ? ' waiting' : ''}`}>
              {[doing, subagents, live ? elapsed(live.since, now) : null].filter(Boolean).join(' · ')}
            </span>
          )}
        </span>
        <span className={`agent-row-state status-${status}`}>{agentWord(status)}</span>
      </button>
      {menu && menu.length > 0 && <Menu label="⋯" ariaLabel={`More for ${name}`} buttonClass="link agent-row-more" items={menu} />}
    </li>
  );
}
