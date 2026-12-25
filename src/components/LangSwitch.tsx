import { useLang, type Lang } from '../i18n';
import { Segments } from './ui';

export default function LangSwitch() {
  const { lang, setLang } = useLang();
  return <Segments<Lang> label="Language" value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'gu', label: 'ગુજરાતી' }]} />;
}
