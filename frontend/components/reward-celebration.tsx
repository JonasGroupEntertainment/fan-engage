import { Check } from "lucide-react";
import styles from "./reward-celebration.module.css";

export default function RewardCelebration() {
  return (
    <div aria-hidden="true" className="relative mx-auto mb-3 grid h-24 w-24 place-items-center">
      {Array.from({ length: 12 }, (_, index) => (
        <span key={index} className="absolute inset-0" style={{ transform: `rotate(${index * 30}deg)` }}>
          <span className={styles.spark} style={{
            backgroundColor: ["#f5bc67", "#d7abff", "#89ebcf"][index % 3],
            animationDelay: `${(index % 3) * 45}ms`,
          }} />
        </span>
      ))}
      <span className={`${styles.seal} grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-fuchsia-500 to-indigo-700 text-white shadow-lg`}>
        <Check size={34} strokeWidth={2.5} />
      </span>
    </div>
  );
}
