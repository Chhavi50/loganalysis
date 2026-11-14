"""Local codebase search service for Code Context Agent."""
import os
from pathlib import Path
from typing import List, Dict, Any, Optional
from app.config import settings
from app.models.schemas import CodeContextItem, CodeContextResult

def search_codebase_for_keywords(keywords: List[str], max_results: int = 3) -> CodeContextResult:
    """
    Search local repository or sample codebase for relevant code snippets matching keywords.
    Clearly indicates when no repository is connected or no matches exist.
    Never fabricates code or paths.
    """
    codebase_path = settings.sample_codebase_dir
    
    if not codebase_path.exists():
        return CodeContextResult(
            available=False,
            source_repository=None,
            items=[],
            search_keywords_used=keywords,
            notes="No local code repository configured or sample codebase directory not found."
        )

    # Normalize search terms (lower case, filter short terms)
    cleaned_keywords = [kw.lower() for kw in keywords if len(kw) >= 3]
    if not cleaned_keywords:
        return CodeContextResult(
            available=False,
            source_repository=str(codebase_path),
            items=[],
            search_keywords_used=[],
            notes="No meaningful search keywords extracted from incident evidence."
        )

    candidates: List[tuple[int, CodeContextItem]] = []
    
    for root, _, files in os.walk(codebase_path):
        for file in files:
            if not file.endswith((".py", ".json", ".yaml", ".yml", ".ini", ".env")):
                continue
            
            full_path = Path(root) / file
            rel_path = full_path.relative_to(codebase_path.parent)
            
            try:
                with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                    lines = f.readlines()
            except Exception:
                continue

            # Scan lines for keywords
            for idx, line in enumerate(lines):
                line_lower = line.lower()
                matched_kw = list(set([kw for kw in cleaned_keywords if kw in line_lower]))
                
                if matched_kw:
                    # Score based on number of matched keywords and python file preference
                    score = len(matched_kw) * 10 + (5 if file.endswith(".py") else 0)
                    start_idx = max(0, idx - 4)
                    end_idx = min(len(lines), idx + 8)
                    snippet = "".join(lines[start_idx:end_idx])
                    
                    item = CodeContextItem(
                        file_path=str(rel_path).replace("\\", "/"),
                        service=file.replace(".py", ""),
                        line_start=start_idx + 1,
                        line_end=end_idx,
                        code_snippet=snippet,
                        relevance_reason=f"Matched keywords: {', '.join(matched_kw)} in {file}"
                    )
                    candidates.append((score, item))

    # Sort candidates by score descending and take top max_results
    candidates.sort(key=lambda x: x[0], reverse=True)
    matched_items = [c[1] for c in candidates[:max_results]]

    if not matched_items:
        return CodeContextResult(
            available=False,
            source_repository=str(codebase_path),
            items=[],
            search_keywords_used=cleaned_keywords,
            notes=f"Sample codebase searched for keywords {cleaned_keywords}, but no relevant matching snippets were found."
        )

    return CodeContextResult(
        available=True,
        source_repository="local://sample_codebase",
        items=matched_items,
        search_keywords_used=cleaned_keywords,
        notes=f"Found {len(matched_items)} relevant code excerpts in local codebase."
    )
