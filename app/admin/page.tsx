import Admin from '../components/Admin';
import { requireChatGPTUser } from '../chatgpt-auth';
export const dynamic='force-dynamic';
export default async function Page(){await requireChatGPTUser('/admin');return <Admin/>;}
