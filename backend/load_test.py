"""Optional API smoke/load test. Only run against a server you own."""
from concurrent.futures import ThreadPoolExecutor
from time import perf_counter
from urllib.request import urlopen
import argparse
import statistics


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:5000/api/config')
    parser.add_argument('--requests', type=int, default=1000)
    parser.add_argument('--concurrency', type=int, default=50)
    args = parser.parse_args()
    if args.requests < 1 or not 1 <= args.concurrency <= args.requests:
        parser.error('Require 1 <= concurrency <= requests.')

    def request(_):
        start = perf_counter()
        try:
            with urlopen(args.url, timeout=10) as response:
                response.read()
                return response.status == 200, (perf_counter() - start) * 1000
        except Exception:
            return False, (perf_counter() - start) * 1000

    start = perf_counter()
    with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        results = list(pool.map(request, range(args.requests)))
    elapsed = perf_counter() - start
    successes = sum(ok for ok, _ in results)
    times = sorted(ms for ok, ms in results if ok)
    print(f'{successes}/{args.requests} requests succeeded; {elapsed:.2f}s total; concurrency {args.concurrency}')
    if times:
        print(f'{successes/elapsed:.1f} successful requests/s; median {statistics.median(times):.1f}ms; p95 {times[min(len(times)-1, int(.95*len(times)))]:.1f}ms')
    if successes != args.requests:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
