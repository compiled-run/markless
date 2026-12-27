import { useRequest } from 'nitro/context';

export function signedIn(request: Request = useRequest()): boolean {
	return request.headers.get('cookie')?.includes('session=') ?? false;
}
