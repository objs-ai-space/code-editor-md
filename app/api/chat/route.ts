import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: NextRequest) {
  try {
    const { messages, fileContext } = await request.json();

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "OpenAI API key not configured" },
        { status: 500 }
      );
    }

    // Build system message with optimized file context
    let systemContent = `You are GitHub Copilot - an AI pair programmer that helps you write code faster. You can:
1. Understand the codebase and current file context
2. Suggest code edits with specific line numbers
3. Provide code improvements, bug fixes, and refactoring suggestions
4. CREATE NEW FILES when requested by the user

IMPORTANT: When suggesting code changes to the currently open file, ALWAYS specify line numbers in this format:
"Lines X-Y:" or "Line X:" followed immediately by a code block with the replacement code.

Example format:
Here's the fix:
Lines 5-8: Update the function to handle edge cases
\`\`\`typescript
function processData(data: string) {
  if (!data) return null;
  return data.trim().toLowerCase();
}
\`\`\`

The line numbers should reference the CURRENT file that is open. Always include line numbers when suggesting code changes.

FILE CREATION: When the user asks you to create a new file, use this format:
CREATE FILE: path/to/filename.ts
\`\`\`typescript
// File content here
export default function MyComponent() {
  return <div>Hello</div>;
}
\`\`\`

Or:
File: src/components/NewComponent.tsx
\`\`\`typescript
// Content here
\`\`\`

Always specify the full file path relative to the project root.`;

    // Emphasize the currently open file
    if (fileContext?.currentFile) {
      systemContent += `\n\n⚠️ IMPORTANT: The user is currently working on file: "${fileContext.currentFile.path}"
This is the ACTIVE file they have open in their editor. When suggesting edits, always reference this file and use its line numbers.
The current content of this file is:
\`\`\`
${fileContext.currentFile.content}
\`\`\`
`;

      if (fileContext.summary) {
        systemContent += `\n\n${fileContext.summary}`;
      }

      if (fileContext.allFiles && fileContext.allFiles.length > 0) {
        systemContent += `\n\n## Other Project Files (for reference):\n`;
        fileContext.allFiles
          .filter((file: { path: string }) => file.path !== fileContext.currentFile.path)
          .forEach((file: { path: string; content: string }) => {
            systemContent += `\n### ${file.path}\n\`\`\`\n${file.content}\n\`\`\`\n`;
          });
      }
    } else {
      // No current file open
      if (fileContext?.summary) {
        systemContent += `\n\n${fileContext.summary}`;
      }

      if (fileContext?.allFiles && fileContext.allFiles.length > 0) {
        systemContent += `\n\n## Available Files:\n`;
        fileContext.allFiles.forEach((file: { path: string; content: string }) => {
          systemContent += `\n### ${file.path}\n\`\`\`\n${file.content}\n\`\`\`\n`;
        });
      }
      
      systemContent += `\n\nNote: No file is currently open in the editor. Ask the user which file they'd like to work on.`;
    }

    const systemMessage = {
      role: "system" as const,
      content: systemContent,
    };

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        systemMessage,
        ...messages.map((msg: { role: string; content: string }) => ({
          role: msg.role as "user" | "assistant",
          content: msg.content,
        })),
      ],
      temperature: 0.7,
      max_tokens: 2000,
    });

    const message = completion.choices[0]?.message?.content || "No response generated";

    return NextResponse.json({ message });
  } catch (error: any) {
    console.error("OpenAI API error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to get response from OpenAI" },
      { status: 500 }
    );
  }
}

