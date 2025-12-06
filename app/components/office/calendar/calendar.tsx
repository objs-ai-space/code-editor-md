// Calendar Component Code for the Code Runner
// This is the default JSX code that runs in the iframe sandbox

export const CALENDAR_CODE = `// Calendar Component - Interactive calendar with markdown sync
// Syncs events and notes with markdown content

function Calendar() {
  const content = useContent();
  
  const [currentDate, setCurrentDate] = React.useState(new Date());
  const [selectedDate, setSelectedDate] = React.useState(null);
  const [events, setEvents] = React.useState({});
  const [viewMode, setViewMode] = React.useState('month'); // 'month' or 'week'

  // Parse events from markdown content
  React.useEffect(() => {
    try {
      // Look for markdown table or list of events
      const lines = content.split('\\n');
      const parsedEvents = {};
      
      // Simple parsing: look for date patterns like "## 2024-01-15" or "- 2024-01-15: Event"
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        
        // Match date patterns: YYYY-MM-DD
        const dateMatch = line.match(/(\\d{4}-\\d{2}-\\d{2})/);
        if (dateMatch) {
          const dateStr = dateMatch[1];
          const eventText = line.replace(/^[#\\-\\*\\s]*/, '').replace(dateStr + '[:\\s]*', '').trim();
          if (eventText) {
            if (!parsedEvents[dateStr]) {
              parsedEvents[dateStr] = [];
            }
            parsedEvents[dateStr].push(eventText);
          }
        }
      }
      
      setEvents(parsedEvents);
    } catch (err) {
      console.error('Failed to parse events:', err);
    }
  }, [content]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1);
  const lastDayOfMonth = new Date(year, month + 1, 0);
  const daysInMonth = lastDayOfMonth.getDate();
  const startingDayOfWeek = firstDayOfMonth.getDay();

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const navigateMonth = (direction) => {
    setCurrentDate(new Date(year, month + direction, 1));
  };

  const navigateToday = () => {
    setCurrentDate(new Date());
    setSelectedDate(null);
  };

  const formatDateKey = (date) => {
    const d = new Date(date);
    return \`\${d.getFullYear()}-\${String(d.getMonth() + 1).padStart(2, '0')}-\${String(d.getDate()).padStart(2, '0')}\`;
  };

  const handleDateClick = (day) => {
    const clickedDate = new Date(year, month, day);
    setSelectedDate(clickedDate);
  };

  const addEvent = (date, eventText) => {
    if (!eventText.trim()) return;
    
    const dateKey = formatDateKey(date);
    const newEvents = { ...events };
    if (!newEvents[dateKey]) {
      newEvents[dateKey] = [];
    }
    newEvents[dateKey].push(eventText);
    setEvents(newEvents);
    
    // Update markdown content
    updateMarkdownWithEvents(newEvents);
  };

  const updateMarkdownWithEvents = (eventsData) => {
    const lines = content.split('\\n');
    let newContent = '';
    
    // Find or create events section
    let eventsSectionStart = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('# Calendar Events') || lines[i].includes('## Events')) {
        eventsSectionStart = i;
        break;
      }
    }
    
    if (eventsSectionStart >= 0) {
      // Replace existing events section
      newContent = lines.slice(0, eventsSectionStart + 1).join('\\n') + '\\n\\n';
    } else {
      // Append events section
      newContent = content + '\\n\\n## Calendar Events\\n\\n';
    }
    
    // Add events sorted by date
    const sortedDates = Object.keys(eventsData).sort();
    for (const dateKey of sortedDates) {
      if (eventsData[dateKey] && eventsData[dateKey].length > 0) {
        newContent += \`### \${dateKey}\\n\`;
        eventsData[dateKey].forEach(event => {
          newContent += \`- \${event}\\n\`;
        });
        newContent += '\\n';
      }
    }
    
    setContent(newContent.trim());
  };

  const getEventsForDate = (day) => {
    const dateKey = formatDateKey(new Date(year, month, day));
    return events[dateKey] || [];
  };

  const isToday = (day) => {
    const today = new Date();
    return day === today.getDate() && 
           month === today.getMonth() && 
           year === today.getFullYear();
  };

  const isSelected = (day) => {
    if (!selectedDate) return false;
    return day === selectedDate.getDate() && 
           month === selectedDate.getMonth() && 
           year === selectedDate.getFullYear();
  };

  // Generate calendar days
  const calendarDays = [];
  
  // Empty cells for days before month starts
  for (let i = 0; i < startingDayOfWeek; i++) {
    calendarDays.push(null);
  }
  
  // Days of the month
  for (let day = 1; day <= daysInMonth; day++) {
    calendarDays.push(day);
  }

  return (
    <div style={{ padding: '20px', fontFamily: 'system-ui', background: '#f8f9fa', minHeight: '100vh' }}>
      {/* Header */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        marginBottom: '24px',
        background: 'white',
        padding: '16px 24px',
        borderRadius: '8px',
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '24px', fontWeight: '600', color: '#1a1a2e' }}>
            {monthNames[month]} {year}
          </h2>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => navigateMonth(-1)}
            style={{
              padding: '8px 16px',
              fontSize: '14px',
              background: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '500'
            }}
          >
            ← Prev
          </button>
          <button
            onClick={navigateToday}
            style={{
              padding: '8px 16px',
              fontSize: '14px',
              background: '#6b7280',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '500'
            }}
          >
            Today
          </button>
          <button
            onClick={() => navigateMonth(1)}
            style={{
              padding: '8px 16px',
              fontSize: '14px',
              background: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '500'
            }}
          >
            Next →
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div style={{
        background: 'white',
        borderRadius: '8px',
        padding: '20px',
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
      }}>
        {/* Day headers */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '8px' }}>
          {dayNames.map(day => (
            <div key={day} style={{
              padding: '12px',
              textAlign: 'center',
              fontWeight: '600',
              fontSize: '12px',
              color: '#6b7280',
              textTransform: 'uppercase'
            }}>
              {day}
            </div>
          ))}
        </div>

        {/* Calendar days */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
          {calendarDays.map((day, index) => {
            if (day === null) {
              return <div key={index} style={{ padding: '12px', minHeight: '80px' }} />;
            }
            
            const dayEvents = getEventsForDate(day);
            const isCurrentDay = isToday(day);
            const isSelectedDay = isSelected(day);
            
            return (
              <div
                key={day}
                onClick={() => handleDateClick(day)}
                style={{
                  padding: '8px',
                  minHeight: '80px',
                  border: isSelectedDay ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  background: isSelectedDay ? '#eff6ff' : isCurrentDay ? '#fef3c7' : 'white',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  if (!isSelectedDay) e.target.style.background = '#f9fafb';
                }}
                onMouseLeave={(e) => {
                  if (!isSelectedDay) e.target.style.background = isCurrentDay ? '#fef3c7' : 'white';
                }}
              >
                <div style={{
                  fontWeight: isCurrentDay ? '700' : '500',
                  fontSize: '14px',
                  color: isCurrentDay ? '#f59e0b' : '#1a1a2e',
                  marginBottom: '4px'
                }}>
                  {day}
                </div>
                {dayEvents.slice(0, 2).map((event, idx) => (
                  <div key={idx} style={{
                    fontSize: '10px',
                    color: '#3b82f6',
                    background: '#eff6ff',
                    padding: '2px 4px',
                    borderRadius: '3px',
                    marginBottom: '2px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}>
                    {event}
                  </div>
                ))}
                {dayEvents.length > 2 && (
                  <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '2px' }}>
                    +{dayEvents.length - 2} more
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Date Details */}
      {selectedDate && (
        <div style={{
          marginTop: '24px',
          background: 'white',
          borderRadius: '8px',
          padding: '20px',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
        }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '600', color: '#1a1a2e' }}>
            {selectedDate.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </h3>
          <div style={{ marginBottom: '12px' }}>
            <strong style={{ fontSize: '14px', color: '#374151' }}>Events:</strong>
            {getEventsForDate(selectedDate.getDate()).length > 0 ? (
              <ul style={{ margin: '8px 0', paddingLeft: '20px' }}>
                {getEventsForDate(selectedDate.getDate()).map((event, idx) => (
                  <li key={idx} style={{ marginBottom: '4px', color: '#6b7280' }}>{event}</li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: '8px 0', color: '#9ca3af', fontSize: '14px' }}>No events scheduled</p>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              placeholder="Add event..."
              onKeyPress={(e) => {
                if (e.key === 'Enter' && e.target.value.trim()) {
                  addEvent(selectedDate, e.target.value);
                  e.target.value = '';
                }
              }}
              style={{
                flex: 1,
                padding: '8px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                fontSize: '14px'
              }}
            />
            <button
              onClick={(e) => {
                const input = e.target.previousSibling;
                if (input && input.value.trim()) {
                  addEvent(selectedDate, input.value);
                  input.value = '';
                }
              }}
              style={{
                padding: '8px 16px',
                fontSize: '14px',
                background: '#3b82f6',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: '500'
              }}
            >
              Add Event
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

render(<Calendar />);
`;

