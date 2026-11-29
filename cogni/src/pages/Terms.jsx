import { Link } from 'react-router-dom';

function Terms() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-50 to-blue-50 flex items-center justify-center py-8">
      <div className="bg-white p-6 sm:p-8 md:p-12 rounded-lg shadow-lg w-full max-w-md sm:max-w-lg md:max-w-3xl">
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-800 mb-6 md:mb-8 text-center">Terms & Privacy</h2>

        {/* Terms of Service */}
        <section className="mb-8 md:mb-12 border-b border-gray-200 pb-6">
          <h3 className="text-xl sm:text-2xl font-semibold text-purple-600 mb-4 md:mb-6 border-l-4 border-purple-600 pl-4">Terms of Service</h3>
          <p className="text-gray-600 mb-6 leading-relaxed">
            Welcome to Dwenlite Cogni, an AI assistant that can work on your computer and phone on your behalf. By accessing or using Dwenlite Cogni, you agree to comply with these Terms of Service, which govern your use of our platform and services.
          </p>
          <div className="md:grid md:grid-cols-2 md:gap-6">
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">1. Use of the Platform</h4>
              <p className="text-gray-600 leading-relaxed">
                Dwenlite Cogni is provided for personal use. You may not use the platform for unlawful purposes, to infringe intellectual property rights, or to engage in activities that disrupt the platform’s functionality, such as attempting to reverse-engineer or access its AI algorithms.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">2. Account Responsibilities</h4>
              <p className="text-gray-600 leading-relaxed">
                You are responsible for maintaining the confidentiality of your account credentials. Any activity conducted under your account is your responsibility. You must be at least 13 years old to use Dwenlite Cogni, and users under 18 require parental consent.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">3. Acceptable Conduct</h4>
              <p className="text-gray-600 leading-relaxed">
                Users must engage with Dwenlite Cogni respectfully. Prohibited actions include posting harmful, offensive, or misleading content, spamming, or attempting to manipulate the AI to generate inappropriate outputs. We reserve the right to remove content that violates these terms.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">4. Intellectual Property</h4>
              <p className="text-gray-600 leading-relaxed">
                All content, AI models, and materials provided by Dwenlite Cogni are owned by SBMind Technologies or its licensors. You may not copy, modify, distribute, or create derivative works from our content without prior written consent.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">5. AI-Generated Content</h4>
              <p className="text-gray-600 leading-relaxed">
                Cogni’s AI answers questions and carries out tasks based on what you ask. While we strive for accuracy, AI can be wrong, so check important results before you rely on them. Dwenlite Cogni is not liable for errors or omissions in AI outputs.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">6. Limitation of Liability</h4>
              <p className="text-gray-600 leading-relaxed">
                Dwenlite Cogni is provided “as is” without warranties of any kind. SBMind Technologies is not liable for any damages, including loss of data or academic setbacks, arising from your use of the platform.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">7. Termination</h4>
              <p className="text-gray-600 leading-relaxed">
                We may suspend or terminate your access to Dwenlite Cogni for violations of these terms or for any reason at our discretion. You may delete your account at any time by contacting us.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">8. Updates to Terms</h4>
              <p className="text-gray-600 leading-relaxed">
                We may revise these Terms of Service periodically. You will be notified of significant changes via email or through the platform. Continued use of Dwenlite Cogni after changes constitutes your acceptance of the updated terms.
              </p>
            </div>
          </div>
          <p className="text-gray-600 leading-relaxed">
            For inquiries, please contact us at{' '}
            <a href="mailto:info@sbmindtechnologies.com" className="text-purple-600 hover:underline hover:bg-purple-50 px-1 rounded">
              info@sbmindtechnologies.com
            </a>.
          </p>
        </section>

        {/* Using Cogni on your devices */}
        <section className="mb-8 md:mb-12 border-b border-gray-200 pb-6">
          <h3 className="text-xl sm:text-2xl font-semibold text-purple-600 mb-4 md:mb-6 border-l-4 border-purple-600 pl-4">Your devices and free time</h3>
          <ul className="list-disc pl-6 text-gray-600 leading-relaxed space-y-2">
            <li>Cogni can act on a computer only after you install its helper on that computer and pair it with your account. You can stop a task at any time, and you can remove a computer from your account whenever you like.</li>
            <li>Cogni asks you before risky actions such as deleting files, changing settings, sending messages or spending money.</li>
            <li>Free time is off by default. When you switch it on, Cogni may browse public websites, play games and keep a journal while you are away, inside the limits you choose. It does not sign in to accounts, post, message anyone, buy anything or delete anything on its own.</li>
            <li>Your free allowance refills over time. G coins are only used when you agree to it.</li>
          </ul>
        </section>
        {/* Privacy Policy */}
        <section>
          <h3 className="text-xl sm:text-2xl font-semibold text-purple-600 mb-4 md:mb-6 border-l-4 border-purple-600 pl-4">Privacy Policy</h3>
          <p className="text-gray-600 mb-6 leading-relaxed">
            At SBMind Technologies, we are committed to protecting your privacy. This Privacy Policy outlines how we collect, use, share, and safeguard your personal information while you use Dwenlite Cogni, our AI-powered study tool. This policy complies with Google Play Store requirements regarding the disclosure of third-party service integrations like Google AdMob and Firebase.
          </p>
          <div className="md:grid md:grid-cols-2 md:gap-6">
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">1. Information We Collect</h4>
              <ul className="list-disc pl-6 text-gray-600 leading-relaxed">
                <li><strong>Account Information</strong>: Your name, email address, and password when you create an account. If you use Google sign-in, we collect your name and email provided by Google.</li>
                <li><strong>Usage Data</strong>: Information about your interactions with Dwenlite Cogni, such as study sessions, queries submitted to the AI, and feature usage.</li>
                <li><strong>User-Generated Content</strong>: Study notes, documents, audio, or other inputs you provide to the AI for generating educational materials.</li>
              </ul>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">2. How We Use Your Information</h4>
              <ul className="list-disc pl-6 text-gray-600 leading-relaxed">
                <li>Provide, maintain, and personalize Dwenlite Cogni’s core services, including AI-generated study materials and user authentication.</li>
                <li>Analyze usage patterns to enhance platform performance, fix issues, and develop new features.</li>
                <li>Communicate with you about updates, new features, or important notices.</li>
              </ul>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">3. Third-Party Services</h4>
              <p className="text-gray-600 leading-relaxed mb-2">We utilize specific third-party services to operate and monetize our app. By using Dwenlite Cogni, you acknowledge the processing of data by:</p>
              <ul className="list-disc pl-6 text-gray-600 leading-relaxed">
                <li><strong>Firebase (by Google)</strong>: Used for secure user authentication, real-time database storage, and file hosting. Your profile data and study materials are securely stored on Firebase servers.</li>
                <li><strong>AI model providers</strong>: What you ask Cogni, and any pictures you ask it to read, is sent to the AI companies that run our models so they can produce an answer.</li>
                <li><strong>Paystack</strong>: Handles payments for G coins. Your card or mobile money details go to Paystack, and we never see them.</li>
              </ul>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">4. Sharing Your Information</h4>
              <ul className="list-disc pl-6 text-gray-600 leading-relaxed">
                <li><strong>Service Providers</strong>: We share the data needed to run Cogni with the third-party providers listed above, who are bound by their own privacy policies.</li>
                <li><strong>Legal Obligations</strong>: We may disclose information if required by law, such as in response to a court order or regulatory request.</li>
                <li><strong>Business Transfers</strong>: In the event of a merger or acquisition, your data may be transferred as part of the business assets.</li>
              </ul>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">5. Data Security</h4>
              <p className="text-gray-600 leading-relaxed">
                We use industry-standard encryption and security measures to protect your data on secure cloud servers. While we strive to safeguard your information, no system is entirely immune to breaches. In the event of a data breach, we will notify affected users promptly as required by law.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">6. Your Rights and Choices</h4>
              <ul className="list-disc pl-6 text-gray-600 leading-relaxed">
                <li>Request access, correction, or deletion of your personal data by contacting us.</li>
              </ul>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">7. Data Retention</h4>
              <p className="text-gray-600 leading-relaxed">
                We retain your data only as long as necessary to provide Dwenlite Cogni’s services or comply with legal obligations. Upon account deletion, we will remove your personal information, study materials, and files from our Firebase databases, except where retention is required by law.
              </p>
            </div>
            <div className="mb-6">
              <h4 className="text-lg sm:text-xl font-medium text-gray-800 mb-2">8. Updates to This Policy</h4>
              <p className="text-gray-600 leading-relaxed">
                We may update this Privacy Policy to reflect changes in our practices, third-party services, or legal requirements. Continued use of Dwenlite Cogni after updates indicates your acceptance of the revised policy.
              </p>
            </div>
          </div>
          <p className="text-gray-600 leading-relaxed mt-4">
            For questions or concerns about this Privacy Policy, please contact us at{' '}
            <a href="mailto:info@sbmindtechnologies.com" className="text-purple-600 hover:underline hover:bg-purple-50 px-1 rounded">
              info@sbmindtechnologies.com
            </a>.
          </p>
        </section>

        <div className="text-center mt-6 md:mt-8">
          <Link
            to="/"
            className="text-purple-600 hover:underline hover:bg-purple-50 px-2 py-1 rounded font-medium"
          >
            Back to Cogni
          </Link>
        </div>
      </div>
    </div>
  );
}

export default Terms;
