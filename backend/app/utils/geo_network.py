"""NetworkX-based agricultural logistics location graph (simulated prototype network)."""

from typing import Dict, List, Tuple
import networkx as nx

# Predefined South India agricultural trade hub network (simulated highway distances in km)
SAMPLE_LOCATIONS: List[str] = [
    "Madurai",
    "Dindigul",
    "Theni",
    "Trichy",
    "Coimbatore",
    "Pollachi",
    "Erode",
    "Salem",
    "Hosur",
    "Chennai",
    "Bengaluru",
]

SAMPLE_EDGES: List[Tuple[str, str, float, float]] = [
    # (city_a, city_b, distance_km, avg_hours)
    ("Madurai", "Dindigul", 65.0, 1.4),
    ("Madurai", "Theni", 76.0, 1.7),
    ("Madurai", "Trichy", 138.0, 2.5),
    ("Dindigul", "Trichy", 102.0, 2.0),
    ("Dindigul", "Coimbatore", 172.0, 3.5),
    ("Dindigul", "Pollachi", 145.0, 3.0),
    ("Theni", "Pollachi", 135.0, 2.9),
    ("Pollachi", "Coimbatore", 42.0, 1.0),
    ("Coimbatore", "Erode", 101.0, 2.0),
    ("Erode", "Salem", 66.0, 1.3),
    ("Trichy", "Salem", 142.0, 2.7),
    ("Trichy", "Chennai", 332.0, 5.8),
    ("Salem", "Hosur", 160.0, 2.9),
    ("Salem", "Chennai", 345.0, 6.0),
    ("Hosur", "Bengaluru", 40.0, 1.1),
    ("Madurai", "Coimbatore", 215.0, 4.3),
    ("Madurai", "Chennai", 462.0, 8.2),
]


def build_logistics_graph() -> nx.Graph:
    graph = nx.Graph()
    for city in SAMPLE_LOCATIONS:
        graph.add_node(city)
    for u, v, dist, hrs in SAMPLE_EDGES:
        graph.add_edge(u, v, distance_km=dist, hours=hrs)
    return graph


LOGISTICS_GRAPH = build_logistics_graph()


def normalize_location(loc: str) -> str:
    cleaned = (loc or "").strip()
    for node in LOGISTICS_GRAPH.nodes:
        if node.lower() == cleaned.lower():
            return node
    # Partial match fallback
    for node in LOGISTICS_GRAPH.nodes:
        if node.lower() in cleaned.lower() or cleaned.lower() in node.lower():
            return node
    return cleaned


def compute_shortest_route(origin: str, destination: str) -> Dict:
    """Compute shortest route and simulated travel time using NetworkX Dijkstra."""
    src = normalize_location(origin)
    dst = normalize_location(destination)

    if src == dst:
        return {
            "origin": src,
            "destination": dst,
            "distance_km": 12.0,  # Local intra-city hub transfer estimate
            "estimated_hours": 0.5,
            "path": [src],
            "route_sequence": f"{src} Local Hub",
            "is_simulated": True,
        }

    if src in LOGISTICS_GRAPH and dst in LOGISTICS_GRAPH:
        try:
            path = nx.shortest_path(LOGISTICS_GRAPH, source=src, target=dst, weight="distance_km")
            dist = nx.shortest_path_length(LOGISTICS_GRAPH, source=src, target=dst, weight="distance_km")
            hours = sum(
                LOGISTICS_GRAPH[path[i]][path[i + 1]]["hours"] for i in range(len(path) - 1)
            )
            return {
                "origin": src,
                "destination": dst,
                "distance_km": round(float(dist), 1),
                "estimated_hours": round(float(hours), 1),
                "path": path,
                "route_sequence": " -> ".join(path),
                "is_simulated": True,
            }
        except nx.NetworkXNoPath:
            pass

    # Fallback heuristic for unknown locations
    return {
        "origin": origin,
        "destination": destination,
        "distance_km": 180.0,
        "estimated_hours": 3.8,
        "path": [origin, destination],
        "route_sequence": f"{origin} -> {destination} (Simulated Regional Estimate)",
        "is_simulated": True,
    }
