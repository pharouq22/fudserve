import urllib.request
import json

try:
    with urllib.request.urlopen('http://localhost:5000/api/services') as response:
        data = json.loads(response.read().decode())
        print(f"Status: {response.status}")
        print(f"Got {len(data)} services")
        for service in data:
            print(service)
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()
