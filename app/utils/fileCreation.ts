export interface FileCreation {
  filePath: string;
  content: string;
  description?: string;
}

/**
 * Parse file creation requests from AI response
 * Looks for patterns like:
 * - CREATE FILE: path/to/file.ts
 * - NEW FILE: path/to/file.ts
 * - Create file: path/to/file.ts
 */
export function parseFileCreations(response: string): FileCreation[] {
  const creations: FileCreation[] = [];
  
  // Pattern 1: Explicit file creation markers
  const fileCreationPatterns = [
    /(?:CREATE|NEW|ADD)\s+FILE[:\s]+([^\n]+)/gi,
    /(?:create|new|add)\s+file[:\s]+([^\n]+)/gi,
    /FILE[:\s]+([^\n]+)\s*(?:with|containing|content)/gi,
  ];

  // Pattern 2: Code blocks with file paths in comments or before
  const codeBlockPattern = /```(?:\w+)?:?([^\n]*)\n([\s\S]*?)```/g;
  
  let match;
  
  // Try explicit patterns first
  for (const pattern of fileCreationPatterns) {
    while ((match = pattern.exec(response)) !== null) {
      const filePath = match[1].trim();
      // Look for code block after this match
      const afterMatch = response.substring(match.index + match[0].length);
      const codeBlockMatch = afterMatch.match(/```(?:\w+)?\n([\s\S]*?)```/);
      
      if (codeBlockMatch) {
        creations.push({
          filePath,
          content: codeBlockMatch[1].trim(),
          description: extractDescription(response, match.index),
        });
      }
    }
  }

  // Pattern 3: Code blocks with file path hints
  let codeBlockMatch;
  const codeBlockRegex = /```(?:\w+)?:?([^\n]*)\n([\s\S]*?)```/g;
  while ((codeBlockMatch = codeBlockRegex.exec(response)) !== null) {
    const potentialPath = codeBlockMatch[1].trim();
    const code = codeBlockMatch[2].trim();
    
    // Check if the first line looks like a file path
    if (potentialPath && (potentialPath.includes("/") || potentialPath.includes("."))) {
      // Check if there's context suggesting file creation
      const beforeBlock = response.substring(Math.max(0, codeBlockMatch.index - 200), codeBlockMatch.index);
      const hasCreationHint = /(?:create|new|add|file|here|below)/i.test(beforeBlock);
      
      if (hasCreationHint && code.length > 0) {
        creations.push({
          filePath: potentialPath,
          content: code,
          description: extractDescription(response, codeBlockMatch.index),
        });
      }
    }
  }

  // Pattern 4: Structured format like "File: path/to/file.ts\n```code```"
  const structuredPattern = /(?:^|\n)(?:File|FILE|Create|CREATE)[:\s]+([^\n]+)\s*\n```(?:\w+)?\n([\s\S]*?)```/gm;
  while ((match = structuredPattern.exec(response)) !== null) {
    const filePath = match[1].trim();
    const content = match[2].trim();
    
    if (filePath && content) {
      creations.push({
        filePath,
        content,
        description: extractDescription(response, match.index),
      });
    }
  }

  return creations;
}

function extractDescription(text: string, matchIndex: number): string {
  const beforeMatch = text.substring(Math.max(0, matchIndex - 150), matchIndex);
  const sentences = beforeMatch.split(/[.!?]\s+/);
  return sentences[sentences.length - 1]?.trim() || "";
}

