export interface CodeEdit {
  file: string;
  startLine: number;
  endLine: number;
  oldCode: string;
  newCode: string;
  description?: string;
}

/**
 * Parse code edits from AI response
 * Looks for patterns like:
 * - Lines X-Y: code block
 * - Line X: code block
 * - Replace lines X-Y with: code block
 */
export function parseCodeEdits(
  response: string,
  currentFile: string | null,
  currentContent: string
): CodeEdit[] {
  const edits: CodeEdit[] = [];
  if (!currentFile || !currentContent) return edits;

  const lines = currentContent.split("\n");

  // Extract all code blocks with their context
  const codeBlockPattern = /```(?:\w+)?\n([\s\S]*?)```/g;
  const codeBlocks: Array<{ code: string; before: string; after: string; index: number }> = [];
  
  let codeBlockMatch;
  while ((codeBlockMatch = codeBlockPattern.exec(response)) !== null) {
    const code = codeBlockMatch[1].trim();
    // Only include code blocks that have substantial content (not just examples)
    if (code.length < 10) continue;
    
    const before = response.substring(Math.max(0, codeBlockMatch.index - 200), codeBlockMatch.index);
    const after = response.substring(
      codeBlockMatch.index + codeBlockMatch[0].length,
      Math.min(response.length, codeBlockMatch.index + codeBlockMatch[0].length + 200)
    );
    codeBlocks.push({ code, before, after, index: codeBlockMatch.index });
  }
  
  // Sort by position in response (earlier = more likely to be the main edit)
  codeBlocks.sort((a, b) => a.index - b.index);

  // Pattern 1: Look for "Lines X-Y:" or "Line X:" patterns before code blocks
  const lineRangePatterns = [
    /lines?\s+(\d+)(?:\s*[-–—]\s*(\d+))?/gi,
    /line\s+(\d+)/gi,
    /lines?\s+(\d+)\s+to\s+(\d+)/gi,
  ];

  // Process code blocks - only create one edit per unique line range
  const processedRanges = new Set<string>();
  
  codeBlocks.forEach(({ code, before }) => {
    // Only process code blocks that appear to be edits (have line references nearby)
    const hasEditIndicators = /(?:lines?|line|replace|update|change|edit|fix|modify)/i.test(before);
    if (!hasEditIndicators && codeBlocks.length > 1) {
      // Skip if no edit indicators and there are multiple code blocks (likely examples)
      return;
    }
    
    // Try patterns in order, stop at first valid match
    for (const pattern of lineRangePatterns) {
      const matches = Array.from(before.matchAll(pattern));
      if (matches.length > 0) {
        const match = matches[matches.length - 1]; // Get the last match (closest to code block)
        const startLine = parseInt(match[1], 10) - 1; // Convert to 0-indexed
        const endLine = match[2] ? parseInt(match[2], 10) - 1 : startLine;

        if (startLine >= 0 && startLine < lines.length && endLine < lines.length) {
          const rangeKey = `${startLine}-${endLine}`;
          
          // Skip if we've already processed this line range
          if (processedRanges.has(rangeKey)) {
            return; // Move to next code block
          }
          
          const oldCode = lines.slice(startLine, endLine + 1).join("\n");
          
          edits.push({
            file: currentFile,
            startLine,
            endLine,
            oldCode,
            newCode: code,
            description: extractDescription(before, match.index || 0),
          });
          
          processedRanges.add(rangeKey);
          return; // Found a match, move to next code block
        }
      }
    }
  });

  // Pattern 2: If no line numbers found, try to match code blocks by similarity
  if (edits.length === 0) {
    codeBlocks.forEach(({ code }) => {
      const match = findSimilarCodeInContent(currentContent, code);
      if (match && match.confidence > 0.5) {
        // Check if this edit already exists (deduplicate)
        const editKey = `${match.startLine}-${match.endLine}`;
        const alreadyExists = edits.some(
          e => `${e.startLine}-${e.endLine}` === editKey && e.newCode === code
        );
        
        if (!alreadyExists) {
          edits.push({
            file: currentFile,
            startLine: match.startLine,
            endLine: match.endLine,
            oldCode: match.code,
            newCode: code,
          });
        }
      }
    });
  }

  // Final deduplication: remove any remaining duplicates
  const uniqueEdits: CodeEdit[] = [];
  const seenKeys = new Set<string>();
  
  for (const edit of edits) {
    const key = `${edit.startLine}-${edit.endLine}-${edit.newCode.substring(0, 50)}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      uniqueEdits.push(edit);
    }
  }

  return uniqueEdits;
}

function extractDescription(text: string, matchIndex: number): string {
  const beforeMatch = text.substring(Math.max(0, matchIndex - 100), matchIndex);
  const sentences = beforeMatch.split(/[.!?]\s+/);
  return sentences[sentences.length - 1]?.trim() || "";
}

function findSimilarCodeInContent(
  content: string,
  newCode: string
): { startLine: number; endLine: number; code: string; confidence: number } | null {
  const lines = content.split("\n");
  const newLines = newCode.split("\n");
  const minLines = Math.min(3, newLines.length);

  // Try to find similar code sections
  for (let i = 0; i <= lines.length - minLines; i++) {
    for (let len = minLines; len <= Math.min(newLines.length, lines.length - i); len++) {
      const section = lines.slice(i, i + len).join("\n");
      const similarity = calculateSimilarity(section.trim(), newLines.slice(0, len).join("\n").trim());
      
      if (similarity > 0.5) {
        // Extend to match full new code if possible
        const fullMatch = lines.slice(i, i + newLines.length).join("\n");
        return {
          startLine: i,
          endLine: i + newLines.length - 1,
          code: fullMatch,
          confidence: similarity,
        };
      }
    }
  }

  return null;
}

function calculateSimilarity(str1: string, str2: string): number {
  const longer = str1.length > str2.length ? str1 : str2;
  const shorter = str1.length > str2.length ? str2 : str1;
  if (longer.length === 0) return 1.0;
  
  const distance = levenshteinDistance(str1, str2);
  return (longer.length - distance) / longer.length;
}

function levenshteinDistance(str1: string, str2: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[str2.length][str1.length];
}


/**
 * Apply code edit to content
 */
export function applyCodeEdit(content: string, edit: CodeEdit): string {
  const lines = content.split("\n");
  const before = lines.slice(0, edit.startLine);
  const after = lines.slice(edit.endLine + 1);
  const newLines = edit.newCode.split("\n");

  return [...before, ...newLines, ...after].join("\n");
}

