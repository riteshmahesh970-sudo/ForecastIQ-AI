import unittest
from fastapi.testclient import TestClient
from server import app


class Tests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def job(self, **data):
        return self.client.post("/api/analyze", json=data)

    def test_dashboard(self):
        self.assertIn("ForecastIQ", self.client.get("/").text)
        self.assertEqual(self.client.get("/health").json()["trading"], "simulated")

    def test_example(self):
        r = self.job(options={"span": 63}).json()
        self.assertTrue(r["demo"])
        self.assertEqual(len(r["result"]["curve"]), 63)

    def test_research(self):
        self.assertEqual(len(self.job(mode="research").json()["result"]), 8)

    def test_forecast(self):
        self.assertGreater(self.job(mode="demand").json()["result"]["forecast"],0)

    def test_budget(self):
        r = self.job(mode="budget",csv="date,category,amount,type\n2025-03-04,Lunch,20,expense").json()
        self.assertFalse(r["demo"])
        self.assertEqual(r["result"]["latest"]["expense"],20)

    def test_invalid(self):
        for payload in [{"csv":"bad"}, {"options":{"kind":"invalid"}}, {"mode":"trade"}, {"options":{"fee":-1}}, {"options":{"fast":60,"slow":20}}]:
            self.assertEqual(self.job(**payload).status_code,422)

    def test_origin(self):
        r=self.client.post("/api/analyze",json={},headers={"Origin":"https://example.org"})
        self.assertEqual(r.status_code,403)
