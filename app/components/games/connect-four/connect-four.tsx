// Connect Four Game Code for the Code Runner
// This is the default JSX code that runs in the iframe sandbox

export const CONNECT_FOUR_CODE = `// Connect Four Game - Bidirectional sync with markdown editor
// Only modifies table cells, preserves all other markdown content
// Pieces drop down columns - click on a column header to drop a piece

function ConnectFourGame() {
  // Use reactive content hook to sync with markdown editor changes
  const content = useContent();
  
  const [board, setBoard] = React.useState([]);
  const [currentPlayer, setCurrentPlayer] = React.useState('X');
  const [winner, setWinner] = React.useState(null);
  const [cols, setCols] = React.useState(7);
  const [rows, setRows] = React.useState(6);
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

    // Get dimensions from header
    const header = lines[tableStart].split('|').filter(c => c.trim() !== '');
    const numCols = Math.max(0, header.length - 1);
    
    // Find first data row (skip empty lines after separator)
    let dataStart = sepIdx + 1;
    while (dataStart < lines.length && lines[dataStart].trim() === '') {
      dataStart++;
    }
    
    // Count data rows (skip empty lines between rows)
    let numRows = 0;
    let consecutiveEmpty = 0;
    for (let i = dataStart; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line === '') {
        consecutiveEmpty++;
        if (consecutiveEmpty > 1) break;
        continue;
      }
      if (!line.startsWith('|')) break;
      consecutiveEmpty = 0;
      numRows++;
    }
    
    if (numCols < 4 || numCols > 10 || numRows < 4 || numRows > 10) return null;

    let dataEnd = dataStart;
    
    // Parse cells - handle empty lines between rows
    const cells = [];
    consecutiveEmpty = 0;
    for (let i = dataStart; i < lines.length; i++) {
      const line = lines[i].trim();
      
      if (line === '') {
        consecutiveEmpty++;
        if (consecutiveEmpty > 1) break;
        continue;
      }
      
      if (!line.startsWith('|')) break;
      
      consecutiveEmpty = 0;
      dataEnd = i + 1;
      
      const parts = line.split('|');
      const row = [];
      for (let col = 1; col <= numCols; col++) {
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
    while (cells.length < numRows) {
      cells.push(Array(numCols).fill(null));
    }

    return { 
      cells: cells.slice(0, numRows), 
      cols: numCols,
      rows: numRows,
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
      setCols(parsed.cols);
      setRows(parsed.rows);
      setTableInfo({ tableStart: parsed.tableStart, sepIdx: parsed.sepIdx, dataStart: parsed.dataStart, dataEnd: parsed.dataEnd });
      
      // Check for existing winner
      setWinner(null);
      for (let r = 0; r < parsed.rows; r++) {
        for (let c = 0; c < parsed.cols; c++) {
          const player = parsed.cells[r]?.[c];
          if (player) {
            const w = checkWinnerAt(parsed.cells, r, c, player, parsed.rows, parsed.cols);
            if (w) { setWinner(w); return; }
          }
        }
      }
    }
  }, [content]);

  // Update ONLY the table data rows in existing markdown
  function updateTableInMarkdown(cells, numRows, numCols) {
    const lines = content.split('\\n');
    const parsed = parseMarkdownTable(content);
    if (!parsed) return content;
    
    // Build new data rows
    const newDataRows = [];
    for (let r = 0; r < numRows; r++) {
      let row = '| ' + r + ' |';
      for (let c = 0; c < numCols; c++) {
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

  // Check for winner at specific position (4 in a row)
  function checkWinnerAt(cells, row, col, player, numRows, numCols) {
    if (!player) return null;
    const directions = [[0,1],[1,0],[1,1],[1,-1]]; // horizontal, vertical, diagonal down-right, diagonal down-left
    for (const [dr, dc] of directions) {
      let count = 1;
      // Check in positive direction
      for (let i = 1; i < 4; i++) {
        if (cells[row+dr*i]?.[col+dc*i] === player) count++;
        else break;
      }
      // Check in negative direction
      for (let i = 1; i < 4; i++) {
        if (cells[row-dr*i]?.[col-dc*i] === player) count++;
        else break;
      }
      if (count >= 4) return player;
    }
    return null;
  }

  // Find the lowest empty row in a column
  function findLowestEmptyRow(col) {
    for (let row = rows - 1; row >= 0; row--) {
      if (!board[row]?.[col]) {
        return row;
      }
    }
    return -1; // Column is full
  }

  // Handle column click (drop piece)
  function handleColumnClick(col) {
    if (winner) return;
    
    const row = findLowestEmptyRow(col);
    if (row === -1) return; // Column is full
    
    const newBoard = board.map((r, ri) => 
      ri === row ? r.map((c, ci) => ci === col ? currentPlayer : c) : [...r]
    );
    
    setBoard(newBoard);
    
    const w = checkWinnerAt(newBoard, row, col, currentPlayer, rows, cols);
    if (w) {
      setWinner(w);
    } else {
      setCurrentPlayer(currentPlayer === 'X' ? 'O' : 'X');
    }
    
    // Update only the table in markdown, preserve everything else
    const newContent = updateTableInMarkdown(newBoard, rows, cols);
    lastContentRef.current = newContent;
    setContent(newContent);
  }

  // Reset game - clear only the table cells
  function resetGame() {
    const empty = Array(rows).fill(null).map(() => Array(cols).fill(null));
    setBoard(empty);
    setWinner(null);
    setCurrentPlayer('X');
    
    const newContent = updateTableInMarkdown(empty, rows, cols);
    lastContentRef.current = newContent;
    setContent(newContent);
  }

  const [hoveredCol, setHoveredCol] = React.useState(null);

  if (board.length === 0) {
    return (
      <div style={{ padding: 20, color: '#666', fontSize: '13px' }}>
        <p>No Connect Four table found in markdown.</p>
        <p style={{ marginTop: 8 }}>Expected format:</p>
        <pre style={{ background: '#f0f0f0', padding: 8, borderRadius: 4, fontSize: '11px', marginTop: 4 }}>
{"|   | 0 | 1 | 2 | ... |\\n|---|---|---|---|-----|\\n| 0 |   |   |   | ... |"}
        </pre>
      </div>
    );
  }

  // Calculate cell size based on available space
  const cellSize = Math.min(50, Math.floor(350 / cols));
  const discSize = cellSize - 8;

  // Colors for the game
  const BOARD_COLOR = '#1e40af';
  const BOARD_DARK = '#1e3a8a';
  const PLAYER_X_COLOR = '#ef4444'; // Red
  const PLAYER_O_COLOR = '#fbbf24'; // Yellow
  const EMPTY_SLOT = '#1a365d';

  const getDiscColor = (cell) => {
    if (cell === 'X') return PLAYER_X_COLOR;
    if (cell === 'O') return PLAYER_O_COLOR;
    return 'transparent';
  };

  return (
    <div style={{ padding: '16px', fontFamily: 'system-ui', background: 'linear-gradient(180deg, #f0f9ff 0%, #e0f2fe 100%)', borderRadius: '8px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: '#1e3a8a', letterSpacing: '-0.5px' }}>
            Connect Four
          </h3>
          {winner ? (
            <p style={{ margin: '6px 0 0', fontSize: '14px', fontWeight: 'bold' }}>
              <span style={{ 
                display: 'inline-flex', 
                alignItems: 'center', 
                gap: '6px',
                padding: '4px 12px',
                background: winner === 'X' ? '#fef2f2' : '#fefce8',
                borderRadius: '20px',
                color: winner === 'X' ? '#dc2626' : '#ca8a04'
              }}>
                🎉 {winner === 'X' ? 'Red' : 'Yellow'} wins!
              </span>
            </p>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
              <span style={{ fontSize: '13px', color: '#64748b' }}>Turn:</span>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '3px 10px',
                background: currentPlayer === 'X' ? '#fef2f2' : '#fefce8',
                borderRadius: '20px',
                fontSize: '13px',
                fontWeight: '600',
                color: currentPlayer === 'X' ? '#dc2626' : '#ca8a04'
              }}>
                <span style={{
                  width: '12px',
                  height: '12px',
                  borderRadius: '50%',
                  background: currentPlayer === 'X' ? PLAYER_X_COLOR : PLAYER_O_COLOR,
                  boxShadow: '0 1px 2px rgba(0,0,0,0.2)'
                }}></span>
                {currentPlayer === 'X' ? 'Red' : 'Yellow'}
              </span>
            </div>
          )}
        </div>
        <button 
          onClick={resetGame}
          style={{ 
            padding: '8px 16px', 
            fontSize: '13px', 
            fontWeight: '600',
            background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)', 
            color: 'white', 
            border: 'none', 
            borderRadius: '6px',
            cursor: 'pointer',
            boxShadow: '0 2px 4px rgba(37, 99, 235, 0.3)',
            transition: 'transform 0.1s, box-shadow 0.1s'
          }}
          onMouseEnter={(e) => {
            e.target.style.transform = 'translateY(-1px)';
            e.target.style.boxShadow = '0 4px 8px rgba(37, 99, 235, 0.4)';
          }}
          onMouseLeave={(e) => {
            e.target.style.transform = 'translateY(0)';
            e.target.style.boxShadow = '0 2px 4px rgba(37, 99, 235, 0.3)';
          }}
        >
          New Game
        </button>
      </div>

      {/* Game Board Container */}
      <div style={{ display: 'inline-block' }}>
        {/* Drop zone - preview piece */}
        <div style={{ 
          display: 'flex', 
          marginBottom: '4px',
          paddingLeft: '4px'
        }}>
          {Array(cols).fill(0).map((_, col) => {
            const isFull = findLowestEmptyRow(col) === -1;
            const isHovered = hoveredCol === col && !winner && !isFull;
            return (
              <div
                key={col}
                style={{
                  width: cellSize,
                  height: cellSize * 0.6,
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'center',
                  margin: '0 2px'
                }}
              >
                {isHovered && (
                  <div style={{
                    width: discSize,
                    height: discSize,
                    borderRadius: '50%',
                    background: currentPlayer === 'X' ? PLAYER_X_COLOR : PLAYER_O_COLOR,
                    opacity: 0.7,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                    animation: 'bounce 0.5s ease infinite'
                  }}></div>
                )}
              </div>
            );
          })}
        </div>

        {/* Blue game board frame */}
        <div style={{ 
          background: \`linear-gradient(180deg, \${BOARD_COLOR} 0%, \${BOARD_DARK} 100%)\`,
          padding: '8px 4px 12px 4px',
          borderRadius: '8px',
          boxShadow: '0 8px 24px rgba(30, 64, 175, 0.4), inset 0 1px 0 rgba(255,255,255,0.1)'
        }}>
          {/* Clickable columns overlay */}
          <div style={{ display: 'flex' }}>
            {Array(cols).fill(0).map((_, col) => {
              const isFull = findLowestEmptyRow(col) === -1;
              return (
                <div
                  key={col}
                  onClick={() => handleColumnClick(col)}
                  onMouseEnter={() => setHoveredCol(col)}
                  onMouseLeave={() => setHoveredCol(null)}
                  style={{
                    cursor: winner || isFull ? 'default' : 'pointer',
                    padding: '0 2px'
                  }}
                >
                  {/* Column of cells */}
                  {board.map((row, ri) => {
                    const cell = row[col];
                    return (
                      <div
                        key={ri}
                        style={{
                          width: cellSize,
                          height: cellSize,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: '4px'
                        }}
                      >
                        {/* Slot hole */}
                        <div style={{
                          width: discSize,
                          height: discSize,
                          borderRadius: '50%',
                          background: cell ? getDiscColor(cell) : EMPTY_SLOT,
                          boxShadow: cell 
                            ? \`inset 0 -3px 6px rgba(0,0,0,0.3), inset 0 3px 6px rgba(255,255,255,0.2), 0 2px 4px rgba(0,0,0,0.2)\`
                            : \`inset 0 4px 8px rgba(0,0,0,0.5)\`,
                          transition: 'background 0.15s ease',
                          border: cell ? 'none' : '2px solid #0f172a'
                        }}>
                          {/* Highlight on disc */}
                          {cell && (
                            <div style={{
                              width: '100%',
                              height: '100%',
                              borderRadius: '50%',
                              background: \`radial-gradient(circle at 30% 30%, rgba(255,255,255,0.4) 0%, transparent 50%)\`
                            }}></div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* Column numbers */}
        <div style={{ 
          display: 'flex', 
          marginTop: '8px',
          paddingLeft: '4px'
        }}>
          {Array(cols).fill(0).map((_, col) => (
            <div
              key={col}
              style={{
                width: cellSize,
                textAlign: 'center',
                fontSize: '11px',
                color: '#64748b',
                fontWeight: '500',
                margin: '0 2px'
              }}
            >
              {col + 1}
            </div>
          ))}
        </div>
      </div>

      {/* CSS for bounce animation */}
      <style>{\`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
      \`}</style>
    </div>
  );
}

render(<ConnectFourGame />);
`;

