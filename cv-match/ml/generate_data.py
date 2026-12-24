"""Sinh BẢN NHÁP dữ liệu giả theo khuôn câu. Mỗi khuôn chỉ nằm trong một tập để không rò rỉ."""
import json
import random

SKILLS = ["Java", "Spring Boot", "Angular", "React", "TypeScript", "Python", "SQL", "PostgreSQL", "MongoDB",
          "Redis", "Kafka", "Docker", "Kubernetes", "AWS", "Azure", "Terraform", "Linux", "CI/CD", "REST API",
          "GraphQL", "Microservices", "Git", "Scrum", "Selenium", "Spring AI", "PyTorch", "Spark", "Airflow",
          "NG-ZORRO", "OpenSearch", "tiếng Anh", "system design"]

TRAIN = {
    "MUST": ["Thành thạo {s}", "Yêu cầu có kinh nghiệm {s}", "Bắt buộc biết {s}", "Có ít nhất 3 năm làm việc với {s}",
             "Nắm vững {s}", "Ứng viên cần sử dụng tốt {s}", "Kinh nghiệm thực tế với {s} là điều kiện cần",
             "Must have experience with {s}", "Strong {s} skills required", "You have solid knowledge of {s}",
             "Proficiency in {s}", "3+ years working with {s}", "Required: {s}", "Hiểu sâu về {s}"],
    "NICE": ["Ưu tiên ứng viên biết {s}", "Biết {s} là một lợi thế", "Có kinh nghiệm {s} là điểm cộng",
             "Nếu từng dùng {s} thì càng tốt", "Khuyến khích ứng viên có {s}", "Lợi thế: {s}",
             "Nice to have: {s}", "{s} is a plus", "Experience with {s} is preferred", "Bonus points for {s}",
             "Familiarity with {s} would be an advantage", "Ideally you have used {s}", "Được cộng điểm nếu biết {s}",
             "Preferably some exposure to {s}"],
    "OTHER": ["Công ty đang xây dựng nền tảng dùng {s}", "Bạn sẽ được đào tạo {s}", "Dự án của chúng tôi chạy trên {s}",
              "Đội ngũ tổ chức chia sẻ về {s} hằng tháng", "Phúc lợi gồm khóa học {s} miễn phí",
              "Môi trường trẻ, nhiều người yêu thích {s}", "We are a company building {s} products",
              "You will have the chance to learn {s}", "Our platform is migrating to {s}",
              "We offer paid {s} certification", "The team hosts {s} meetups", "Lương cạnh tranh, review 2 lần mỗi năm",
              "Gửi CV về phòng nhân sự, tiêu đề ghi vị trí {s}", "Our office is in the city centre near the {s} hub"],
}
VAL = {
    "MUST": ["Cần thành thạo {s}", "Đòi hỏi kỹ năng {s} vững", "You must know {s}", "Hands-on {s} is essential"],
    "NICE": ["Có thêm {s} thì tốt", "Ưu tiên nếu đã làm {s}", "{s} would be nice", "Extra credit for {s}"],
    "OTHER": ["Sản phẩm chính viết bằng {s}", "Công ty tài trợ thi chứng chỉ {s}", "We love talking about {s}",
              "Join our {s} community days"],
}
TEST = {
    "MUST": ["Không thể thiếu khả năng làm việc với {s}", "Bạn phải từng triển khai {s} trên sản phẩm thật",
             "We expect deep {s} expertise", "Solid command of {s} is non-negotiable"],
    "NICE": ["Sẽ đánh giá cao nếu bạn hiểu {s}", "Chưa biết {s} cũng được nhưng biết thì hơn",
             "Exposure to {s} is welcome", "It helps if you have touched {s}"],
    "OTHER": ["Sau thử việc bạn có thể chuyển sang nhóm {s}", "Văn phòng có thư viện sách về {s}",
              "Our founders previously worked on {s}", "Lunch talks sometimes cover {s}"],
}


def rows(split: str, templates: dict, per_template: int, rng: random.Random):
    for label, patterns in templates.items():
        for index, pattern in enumerate(patterns):
            skills = rng.sample(SKILLS, per_template if "{s}" in pattern else 1)
            for skill in skills:
                yield {"text": pattern.format(s=skill), "label": label, "source_id": f"{split}-{label}-{index}"}


if __name__ == "__main__":
    rng = random.Random(7)
    for split, templates, count in (("train", TRAIN, 28), ("val", VAL, 16), ("test", TEST, 8)):
        with open(f"data/{split}.jsonl", "w", encoding="utf-8") as file:
            for row in rows(split, templates, count, rng):
                file.write(json.dumps(row, ensure_ascii=False) + "\n")
