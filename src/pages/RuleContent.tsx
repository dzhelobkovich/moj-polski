import { Fragment } from "react";
function inline(s: string) {
  return s
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)
    .map((v, i) =>
      v.startsWith("**") && v.endsWith("**") ? (
        <strong key={i}>{v.slice(2, -2)}</strong>
      ) : v.startsWith("*") && v.endsWith("*") ? (
        <em key={i}>{v.slice(1, -1)}</em>
      ) : (
        <Fragment key={i}>{v}</Fragment>
      ),
    );
}
export default function RuleContent({ content }: { content: string }) {
  const lines = content.replace(/\r/g, "").split("\n");
  const blocks = [];
  let i = 0;
  const cells = (s: string) =>
    s
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((x) => x.trim());
  while (i < lines.length) {
    const line = lines[i].trim();
    const k = i++;
    if (!line) continue;
    if (
      line.includes("|") &&
      i < lines.length &&
      /^\s*\|?\s*:?-{3,}/.test(lines[i])
    ) {
      const head = cells(line);
      i++;
      const rows = [];
      while (i < lines.length && lines[i].includes("|"))
        rows.push(cells(lines[i++]));
      blocks.push(
        <div className="rule-table" key={k}>
          <table>
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j}>{inline(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, j) => (
                <tr key={j}>
                  {r.map((c, n) => (
                    <td key={n}>{inline(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^#{1,6}\s/.test(line)) {
      blocks.push(<h3 key={k}>{inline(line.replace(/^#+\s+/, ""))}</h3>);
      continue;
    }
    if (/^[-•*]\s/.test(line)) {
      const items = [line.slice(2)];
      while (i < lines.length && /^[-•*]\s/.test(lines[i].trim()))
        items.push(lines[i++].trim().slice(2));
      blocks.push(
        <ul key={k}>
          {items.map((v, j) => (
            <li key={j}>{inline(v)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    blocks.push(<p key={k}>{inline(line)}</p>);
  }
  return <div className="rule-content">{blocks}</div>;
}
