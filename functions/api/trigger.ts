import {
  constantTimeEqual,
  corsPreflightResponse,
  jsonResponse,
} from '../../shared/cfUtils';

const GITHUB_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export const onRequestOptions: PagesFunction<Env> = async () => {
  return corsPreflightResponse('POST, OPTIONS');
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const missing: string[] = [];
  if (!env.GITHUB_PAT) missing.push('GITHUB_PAT');
  if (!env.GITHUB_REPO) missing.push('GITHUB_REPO');
  if (!env.TRIGGER_PIN) missing.push('TRIGGER_PIN');

  if (missing.length > 0) {
    return jsonResponse(
      {
        error: `尚未啟用手動觸發更新功能，缺少環境變數：${missing.join(', ')}`,
      },
      503,
      { 'Cache-Control': 'no-store' },
    );
  }

  const repo = env.GITHUB_REPO as string;
  if (!GITHUB_REPO_RE.test(repo)) {
    return jsonResponse(
      { error: 'GITHUB_REPO 格式錯誤，應為 owner/repo' },
      500,
      { 'Cache-Control': 'no-store' },
    );
  }

  const providedPin = request.headers.get('X-Trigger-Pin') ?? '';
  if (!providedPin || !constantTimeEqual(providedPin, env.TRIGGER_PIN as string)) {
    return jsonResponse(
      { error: '驗證碼 PIN 不正確，請重新輸入後再試。' },
      401,
      { 'Cache-Control': 'no-store' },
    );
  }

  const workflowFile = (env.GITHUB_WORKFLOW_FILE || 'collect-flights.yml').trim();
  const branch = (env.GITHUB_BRANCH || 'main').trim();
  const dispatchUrl = `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(
    workflowFile,
  )}/dispatches`;

  try {
    const ghRes = await fetch(dispatchUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GITHUB_PAT as string}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'auto-clearance-flight-calendar',
      },
      body: JSON.stringify({ ref: branch }),
    });

    if (ghRes.status === 204 || ghRes.ok) {
      return jsonResponse(
        {
          ok: true,
          message: '已成功觸發 GitHub Actions 背景更新，預計 2～5 分鐘後自動同步完成。',
        },
        202,
        { 'Cache-Control': 'no-store' },
      );
    }

    const detail = await ghRes.text().catch(() => '');
    return jsonResponse(
      {
        error: `呼叫 GitHub Actions 失敗（HTTP ${ghRes.status}）${detail ? `：${detail.slice(0, 160)}` : ''}`,
      },
      502,
      { 'Cache-Control': 'no-store' },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : '網路錯誤';
    return jsonResponse(
      { error: `連線 GitHub API 失敗：${message}` },
      502,
      { 'Cache-Control': 'no-store' },
    );
  }
};
