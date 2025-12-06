import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

interface FileInfo {
  name: string;
  path: string;
  content: string;
}

// Scan for .md files in the docs/md directory, components/games, and components/office directories
function scanForMdFiles(baseDir: string): FileInfo[] {
  const files: FileInfo[] = [];
  
  // Scan docs/md directory
  const docsDir = path.join(baseDir, "app/docs/md");
  if (fs.existsSync(docsDir)) {
    scanDirForMd(docsDir, files);
  }
  
  // Scan components/games directory (where game .md files are now stored alongside .tsx files)
  const gamesDir = path.join(baseDir, "app/components/games");
  if (fs.existsSync(gamesDir)) {
    scanDirForMd(gamesDir, files);
  }
  
  // Scan components/office directory (where office component .md files are stored alongside .tsx files)
  const officeDir = path.join(baseDir, "app/components/office");
  if (fs.existsSync(officeDir)) {
    scanDirForMd(officeDir, files);
  }
  
  return files;
}

// Helper function to recursively scan directory for .md files
function scanDirForMd(dir: string, files: FileInfo[], relativePath: string = "") {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relPath = relativePath ? `${relativePath}/${entry.name}` : entry.name;
      
      if (entry.isDirectory()) {
        scanDirForMd(fullPath, files, relPath);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        try {
          const content = fs.readFileSync(fullPath, "utf-8");
          files.push({
            name: entry.name,
            path: relPath,
            content,
          });
        } catch (err) {
          console.error(`Failed to read file ${fullPath}:`, err);
        }
      }
    }
  } catch (err) {
    console.error(`Failed to scan directory ${dir}:`, err);
  }
}

// Scan for .tsx files (for corresponding code files) in games and office directories
function scanForTsxFiles(baseDir: string): FileInfo[] {
  const files: FileInfo[] = [];
  
  function scanDir(dir: string, relativePath: string = "") {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relPath = relativePath ? `${relativePath}/${entry.name}` : entry.name;
        
        if (entry.isDirectory()) {
          scanDir(fullPath, relPath);
        } else if (entry.isFile() && (entry.name.endsWith(".tsx") || entry.name.endsWith(".jsx"))) {
          // Skip index files
          if (entry.name === "index.ts" || entry.name === "index.tsx") continue;
          
          try {
            const content = fs.readFileSync(fullPath, "utf-8");
            // Extract the actual code (skip the export wrapper)
            let codeContent = content;
            
            // If the file exports a const with code, extract just the code string
            // Match from after the opening backtick to before the closing backtick
            const exportStart = content.indexOf("export const ");
            if (exportStart !== -1) {
              const backtickStart = content.indexOf("`", exportStart);
              if (backtickStart !== -1) {
                // Find the matching closing backtick (not escaped)
                let backtickEnd = content.length - 1;
                for (let i = content.length - 1; i > backtickStart; i--) {
                  if (content[i] === '`' && content[i - 1] !== '\\') {
                    backtickEnd = i;
                    break;
                  }
                }
                codeContent = content.substring(backtickStart + 1, backtickEnd);
                // Unescape template literal escapes
                // In template literals, \\ becomes \, \` becomes `, etc.
                // We need to simulate what JavaScript does when evaluating the template literal
                codeContent = codeContent
                  .replace(/\\`/g, '`')      // \` -> `
                  .replace(/\\\\/g, '\\');   // \\ -> \ (double backslash to single)
              }
            }
            
            files.push({
              name: entry.name,
              path: relPath,
              content: codeContent,
            });
          } catch (err) {
            console.error(`Failed to read file ${fullPath}:`, err);
          }
        }
      }
    } catch (err) {
      console.error(`Failed to scan directory ${dir}:`, err);
    }
  }
  
  // Scan games directory
  const gamesDir = path.join(baseDir, "app/components/games");
  if (fs.existsSync(gamesDir)) {
    scanDir(gamesDir);
  }
  
  // Scan office directory
  const officeDir = path.join(baseDir, "app/components/office");
  if (fs.existsSync(officeDir)) {
    scanDir(officeDir);
  }
  
  return files;
}

export async function GET(request: NextRequest) {
  try {
    // Get the project root directory
    const baseDir = process.cwd();
    
    // Scan for .md files
    const mdFiles = scanForMdFiles(baseDir);
    
    // Scan for .tsx files
    const tsxFiles = scanForTsxFiles(baseDir);
    
    return NextResponse.json({
      success: true,
      mdFiles,
      tsxFiles,
      baseDir,
    });
  } catch (error: any) {
    console.error("Error scanning files:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

