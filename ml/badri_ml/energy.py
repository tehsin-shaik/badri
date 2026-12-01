"""Energy budget for the simulated patch.

All constants are illustrative placeholders, not measurements of any device. Replace them with
datasheet or published values before drawing conclusions about a real patch. What the model is
meant to capture is the shape of the trade-off: energy scales with how often the patch reads and
transmits, so sampling less often is the main lever.
"""
from dataclasses import dataclass


@dataclass
class EnergyModel:
    read_uJ_per_marker: float = 50.0   # one electrochemical measurement of one marker (placeholder)
    tx_uJ_per_packet: float = 100.0    # one BLE packet with the readings (placeholder)
    infer_pJ_per_mac: float = 10.0     # on-patch inference cost per multiply-accumulate (placeholder)

    def per_reading_uJ(self, n_markers, infer_macs=0):
        return n_markers * self.read_uJ_per_marker + self.tx_uJ_per_packet + infer_macs * self.infer_pJ_per_mac * 1e-6

    def per_day_mJ(self, n_markers, interval_h, infer_macs=0):
        return self.per_reading_uJ(n_markers, infer_macs) * (24.0 / interval_h) / 1000.0
