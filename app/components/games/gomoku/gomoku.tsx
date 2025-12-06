// Gomoku Game Code for the Code Runner
// This is the default JSX code that runs in the iframe sandbox

export const GOMOKU_CODE = `// Gomoku Game - Bidirectional sync with markdown editor
// Only modifies table cells, preserves all other markdown content

function GomokuGame() {
  // Use reactive content hook to sync with markdown editor changes
  const content = useContent();
  
  const [board, setBoard] = React.useState([]);
  const [currentPlayer, setCurrentPlayer] = React.useState('X');
  const [winner, setWinner] = React.useState(null);
  const [boardSize, setBoardSize] = React.useState(15);
  const [tableInfo, setTableInfo] = React.useState(null); // Store table location info

  // Parse markdown table - returns cells and position info
  function parseMarkdownTable(md) {
    const lines = md.split('\\n');
    const tableStart = lines.findIndex(line => line.includes('|') && /\\|\\s*0\\s*\\|/.test(line));
    if (tableStart === -1) return null;

    // Find separator line (skip empty lines)
    let sepIdx = -1;
    for (let i = tableStart + 1; i < Math.min(tableStart + 5, lines.length); i++) {
      const line = lines[i].trim();
      if (line === '') continue; // Skip empty lines
      if (line.match(/^\\|[\\s\\-|]+\\|?$/)) { sepIdx = i; break; }
    }
    if (sepIdx === -1) return null;

    // Get size from header
    const header = lines[tableStart].split('|').filter(c => c.trim() !== '');
    const size = Math.max(0, header.length - 1);
    if (size < 5 || size > 20) return null;

    // Find first data row (skip empty lines after separator)
    let dataStart = sepIdx + 1;
    while (dataStart < lines.length && lines[dataStart].trim() === '') {
      dataStart++;
    }
    
    let dataEnd = dataStart;
    
    // Parse cells - handle empty lines between rows
    const cells = [];
    let consecutiveEmpty = 0;
    for (let i = dataStart; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Skip empty lines but track them
      if (line === '') {
        consecutiveEmpty++;
        // If we see too many empty lines, assume table ended
        if (consecutiveEmpty > 1) break;
        continue;
      }
      
      // If line doesn't start with |, table ended
      if (!line.startsWith('|')) break;
      
      consecutiveEmpty = 0;
      dataEnd = i + 1;
      
      const parts = line.split('|');
      const row = [];
      for (let col = 1; col <= size; col++) {
        const val = (parts[col + 1] || '').trim().toUpperCase();
        row.push(val === 'X' ? 'X' : val === 'O' ? 'O' : null);
      }
      if (row.length > 0) cells.push(row);
    }
    
    // Skip any trailing empty lines to include them in dataEnd
    while (dataEnd < lines.length && lines[dataEnd].trim() === '') {
      dataEnd++;
    }

    // Ensure we have the right number of rows
    while (cells.length < size) {
      cells.push(Array(size).fill(null));
    }

    return { 
      cells: cells.slice(0, size), 
      size, 
      tableStart, 
      sepIdx,
      dataStart,
      dataEnd
    };
  }

  // Parse on mount and when content changes from EXTERNAL source
  const lastContentRef = React.useRef(content);
  
  React.useEffect(() => {
    // Only re-parse if content changed externally (not from our own setContent)
    if (content === lastContentRef.current && board.length > 0) return;
    lastContentRef.current = content;
    
    const parsed = parseMarkdownTable(content);
    if (parsed) {
      setBoard(parsed.cells);
      setBoardSize(parsed.size);
      setTableInfo({ tableStart: parsed.tableStart, sepIdx: parsed.sepIdx, dataStart: parsed.dataStart, dataEnd: parsed.dataEnd });
      
      // Check for existing winner
      setWinner(null);
      for (let r = 0; r < parsed.size; r++) {
        for (let c = 0; c < parsed.size; c++) {
          const player = parsed.cells[r]?.[c];
          if (player) {
            const w = checkWinnerAt(parsed.cells, r, c, player);
            if (w) { setWinner(w); return; }
          }
        }
      }
    }
  }, [content]);

  // Update ONLY the table data rows in existing markdown
  function updateTableInMarkdown(cells, size) {
    const lines = content.split('\\n');
    const parsed = parseMarkdownTable(content);
    if (!parsed) return content;
    
    // Build new data rows
    const newDataRows = [];
    for (let r = 0; r < size; r++) {
      let row = '| ' + r + ' |';
      for (let c = 0; c < size; c++) {
        const v = cells[r]?.[c] || ' ';
        row += ' ' + v + ' |';
      }
      newDataRows.push(row);
    }
    
    // Replace only the data rows, keep everything else
    const before = lines.slice(0, parsed.dataStart);
    const after = lines.slice(parsed.dataEnd);
    
    return [...before, ...newDataRows, ...after].join('\\n');
  }

  // Check for winner at specific position
  function checkWinnerAt(cells, row, col, player) {
    if (!player) return null;
    const directions = [[0,1],[1,0],[1,1],[1,-1]];
    for (const [dr, dc] of directions) {
      let count = 1;
      for (let i = 1; i < 5; i++) {
        if (cells[row+dr*i]?.[col+dc*i] === player) count++;
        else break;
      }
      for (let i = 1; i < 5; i++) {
        if (cells[row-dr*i]?.[col-dc*i] === player) count++;
        else break;
      }
      if (count >= 5) return player;
    }
    return null;
  }

  // Handle cell click
  function handleClick(row, col) {
    if (winner || board[row]?.[col]) return;
    
    const newBoard = board.map((r, ri) => 
      ri === row ? r.map((c, ci) => ci === col ? currentPlayer : c) : [...r]
    );
    
    setBoard(newBoard);
    
    const w = checkWinnerAt(newBoard, row, col, currentPlayer);
    if (w) {
      setWinner(w);
    } else {
      setCurrentPlayer(currentPlayer === 'X' ? 'O' : 'X');
    }
    
    // Update only the table in markdown, preserve everything else
    const newContent = updateTableInMarkdown(newBoard, boardSize);
    lastContentRef.current = newContent;
    setContent(newContent);
  }

  // Reset game - clear only the table cells
  function resetGame() {
    const empty = Array(boardSize).fill(null).map(() => Array(boardSize).fill(null));
    setBoard(empty);
    setWinner(null);
    setCurrentPlayer('X');
    
    const newContent = updateTableInMarkdown(empty, boardSize);
    lastContentRef.current = newContent;
    setContent(newContent);
  }

  if (board.length === 0) {
    return (
      <div style={{ padding: 20, color: '#666', fontSize: '13px' }}>
        <p>No Gomoku table found in markdown.</p>
        <p style={{ marginTop: 8 }}>Expected format:</p>
        <pre style={{ background: '#f0f0f0', padding: 8, borderRadius: 4, fontSize: '11px', marginTop: 4 }}>
{"|   | 0 | 1 | 2 | ... |\\n|---|---|---|---|-----|\\n| 0 |   |   |   | ... |"}
        </pre>
      </div>
    );
  }

  const cellSize = Math.min(26, Math.floor(320 / boardSize));

  return (
    <div style={{ padding: '12px', fontFamily: 'system-ui' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '14px', color: '#1a1a2e' }}>
            Gomoku ({boardSize}x{boardSize})
          </h3>
          {winner ? (
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#22c55e', fontWeight: 'bold' }}>
              🎉 Player {winner} wins!
            </p>
          ) : (
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#666' }}>
              Turn: <strong style={{ color: currentPlayer === 'X' ? '#3b82f6' : '#ef4444' }}>{currentPlayer}</strong>
            </p>
          )}
        </div>
        <button 
          onClick={resetGame}
          style={{ 
            padding: '6px 12px', 
            fontSize: '11px', 
            background: '#3b82f6', 
            color: 'white', 
            border: 'none', 
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          Reset
        </button>
      </div>
      
      <div style={{ 
        display: 'inline-block', 
        background: '#d4a574', 
        padding: '6px', 
        borderRadius: '4px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
      }}>
        {board.map((row, ri) => (
          <div key={ri} style={{ display: 'flex' }}>
            {row.map((cell, ci) => (
              <div
                key={ci}
                onClick={() => handleClick(ri, ci)}
                style={{
                  width: cellSize,
                  height: cellSize,
                  border: '1px solid #8b6914',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: cell || winner ? 'default' : 'pointer',
                  background: cell ? (cell === 'X' ? '#dbeafe' : '#fee2e2') : '#d4a574',
                  fontSize: Math.floor(cellSize * 0.55) + 'px',
                  fontWeight: 'bold',
                  color: cell === 'X' ? '#1d4ed8' : cell === 'O' ? '#dc2626' : 'transparent',
                  transition: 'background 0.1s'
                }}
                onMouseEnter={(e) => !cell && !winner && (e.target.style.background = '#c9975a')}
                onMouseLeave={(e) => !cell && (e.target.style.background = '#d4a574')}
              >
                {cell || '·'}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

render(<GomokuGame />);
`;

