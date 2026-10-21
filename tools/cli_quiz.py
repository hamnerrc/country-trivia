import json
import random
from pathlib import Path


def play_quiz():
    file_path = Path(__file__).resolve().parent.parent / "data" / "questions.json"

    if not file_path.exists():
        print("Error: questions.json not found. Run your generator script first!")
        return

    # Load data
    with open(file_path, "r", encoding="utf-8") as f:
        data = json.loads(f.read())

    # Flatten all questions into a single list
    # Each entry will be (country_name, question_data)
    all_questions = []
    for iso_code, details in data.items():
        country_name = details["name"]
        for q in details["questions"]:
            all_questions.append((country_name, q))

    if not all_questions:
        print("No questions found in the file!")
        return

    print(f"--- TERRA Quiz Mode ---")
    print(f"Loaded {len(all_questions)} questions from {len(data)} countries.")
    print(f"Controls: [n] Next/Show Answer  |  [q] Quit")
    print("------------------------\n")

    while True:
        # Pick a random question
        country, q_data = random.choice(all_questions)

        print(f"COUNTRY: {country}")
        print(f"QUESTION ({q_data.get('difficulty', '?')}/4): {q_data['q']}")
        for i, choice in enumerate(q_data["choices"]):
            print(f"  {i}) {choice}")

        # Wait for "n" to show answer
        user_input = input("\n[n] Show Answer / [q] Quit: ").lower().strip()

        if user_input == "q":
            break

        # Show answer
        correct_idx = q_data["answer"]
        print(f"\n>> ANSWER: {q_data['choices'][correct_idx]}")
        print("-" * 30)

        # Wait for "n" for next question
        user_input = input("[n] Next Question / [q] Quit: ").lower().strip()

        if user_input == "q":
            break
        print("\n" * 2)  # Add some space between rounds

    print("Quiz closed. See ya!")


if __name__ == "__main__":
    play_quiz()
