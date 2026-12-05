import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useGameStore } from '../../store/gameStore';

export function ChatPanel() {
  const chat = useGameStore((s) => s.chat);
  const sendChat = useGameStore((s) => s.sendChat);
  const username = useGameStore((s) => s.username);
  const [text, setText] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [chat]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendChat(text);
    setText('');
  };

  return (
    <div className="panel chat-panel">
      <div className="chat-log" ref={logRef}>
        {chat.map((m) => {
          const isSystem = m.author === 'System';
          return (
            <div
              key={m.id}
              className={`chat-msg${m.team === 'red' ? ' red' : ''}${isSystem ? ' system' : ''}${m.author === username ? ' mine' : ''}`}
            >
              <span className="author">{m.author}: </span>
              <span>{m.text}</span>
            </div>
          );
        })}
      </div>
      <form className="chat-form" onSubmit={onSubmit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          maxLength={120}
        />
        <button type="submit" aria-label="Send">
          ➤
        </button>
      </form>
    </div>
  );
}
