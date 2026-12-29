export function useClock(every = 10_000) {
	let value = $state(Date.now());
	$effect(() => {
		const timer = setInterval(() => (value = Date.now()), every);
		return () => clearInterval(timer);
	});
	return {
		get value() {
			return value;
		}
	};
}
