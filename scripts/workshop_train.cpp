// Runs BackPropagation's own main() unchanged, then saves the weights it ended with. From .work/ref/BackPropagation:
// g++ -std=c++20 -Ofast -march=native -I. ../../../scripts/workshop_train.cpp -o ../../train && ../../train
#include <algorithm>
#include <chrono>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <memory>
#include <random>
#include <sstream>
#include <string>
#include <thread>
#include <vector>
#include "CSV.h"
#define private public
#include "backPropagation.h"
#undef private
struct Saved : backPropagation<double> {
    using backPropagation<double>::backPropagation;
    ~Saved() { int i = 0; for (auto &[W, b]: weightsAndBiases) { ++i; MatrixToCsv("../../net_W" + std::to_string(i) + ".csv", W, 17); MatrixToCsv("../../net_b" + std::to_string(i) + ".csv", b, 17); } }
};
#define backPropagation Saved_
template<typename T> using Saved_ = Saved;
#include "main.cpp"
