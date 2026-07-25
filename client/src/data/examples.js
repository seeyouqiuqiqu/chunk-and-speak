import { PARSE_MODES } from '../utils/wordUtils.js'

export const EXAMPLES = {
  [PARSE_MODES.AUTO]: [
    { id: 'word', label: '单词示例', text: 'actually' },
    { id: 'phrase', label: '短语示例', text: 'work out' },
    {
      id: 'zh-sleep',
      label: '中文示例',
      text: '我本来想早点睡，但刷着手机就忘了时间。',
    },
    {
      id: 'sentence',
      label: '句子示例',
      text: "I didn't mean to come across as rude.",
    },
  ],
  [PARSE_MODES.ENGLISH]: [
    { id: 'word', label: '单词示例', text: 'actually' },
    { id: 'phrase', label: '短语示例', text: 'work out' },
    {
      id: 'sentence',
      label: '句子示例',
      text: "I didn't mean to come across as rude.",
    },
    {
      id: 'paragraph',
      label: '段落示例',
      text: 'Notwithstanding the prevailing economic headwinds, the organization has demonstrated remarkable resilience in maintaining operational efficiency while simultaneously pursuing strategic diversification initiatives.',
    },
  ],
  [PARSE_MODES.CHINESE_TO_ENGLISH]: [
    {
      id: 'zh-sleep',
      label: '晚睡',
      text: '我本来想早点睡，但刷着手机就忘了时间。',
    },
    {
      id: 'zh-busy',
      label: '婉拒',
      text: '我也不是不想参加，就是最近事情有点多。',
    },
    {
      id: 'zh-help',
      label: '拜托',
      text: '你方便的时候帮我看一下，不着急。',
    },
    {
      id: 'zh-mix',
      label: '中英混合',
      text: '我需要和 coach 确认一下明天的 training plan。',
    },
  ],
}

export function getExamplesForUiMode(uiMode) {
  return EXAMPLES[uiMode] || EXAMPLES[PARSE_MODES.AUTO]
}
